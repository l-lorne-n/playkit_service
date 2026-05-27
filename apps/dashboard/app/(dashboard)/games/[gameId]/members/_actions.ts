"use server"

import { revalidatePath } from "next/cache"
import { clerkClient } from "@clerk/nextjs/server"
import {
  addGameMember,
  countGameMembersByRole,
  getGameById,
  getGameMembership,
  removeGameMember,
  updateGameMemberRole,
} from "@playkit/db"
import {
  fail,
  isActor,
  ok,
  requireActorRole,
  validate,
  writeAudit,
  type ActionResult,
  type Actor,
} from "@playkit/console/server"
import { getOwnerContext } from "@/utils/owner"
import { canManageMembersWithRole } from "@/utils/game-roles"
import {
  InviteMemberSchema,
  RemoveMemberSchema,
  UpdateRoleSchema,
  type InviteMemberInput,
  type RemoveMemberInput,
  type UpdateRoleInput,
} from "./_schemas"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

function revalidate(gameId: string) {
  revalidatePath(`/games/${gameId}/members`)
}

type GuardOk = {
  ok: true
  actor: Actor
  ctx: Awaited<ReturnType<typeof getOwnerContext>>
}
type GuardFail = { ok: false; result: ActionResult<never> }

/**
 * Common guard for every action on this page:
 *  - actor has a platform role (developer+)
 *  - game exists and belongs to the active owner
 *  - actor is org:admin OR has game_role === 'owner' on this game
 *
 * Returns the resolved context on success, or a `fail()` ActionResult on
 * denial — caller passes that straight back.
 */
async function guard(gameId: string): Promise<GuardOk | GuardFail> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return { ok: false, result: actor as ActionResult<never> }

  const ctx = await getOwnerContext()
  const game = await getGameById(gameId)
  if (!game) {
    return { ok: false, result: fail("NOT_FOUND", "Game not found") }
  }
  const gameOwner = game.owner_id ?? game.user_id
  if (gameOwner !== ctx.ownerId) {
    return { ok: false, result: fail("FORBIDDEN", "Game is not owned by your workspace") }
  }

  const myRole = await getGameMembership(gameId, actor.userId)
  if (!canManageMembersWithRole(ctx.orgRole, myRole)) {
    return {
      ok: false,
      result: fail("FORBIDDEN", "Only org admins or game owners can manage members"),
    }
  }

  // isActor narrows the type — this assertion is just for clarity.
  return { ok: true, actor, ctx }
}

/* -------------------------------------------------------------------------- */
/* Invite a new member                                                         */
/* -------------------------------------------------------------------------- */
export async function inviteMemberAction(
  input: InviteMemberInput,
): Promise<ActionResult<{ userId: string }>> {
  const parsed = validate(InviteMemberSchema, input)
  if (!parsed.ok) return parsed

  const g = await guard(parsed.data.gameId)
  if (!g.ok) return g.result

  // If we're in an org, require the invited user to be a member of that org.
  // Personal mode (no orgId) means the invitee must equal the workspace owner
  // — which is already in the members table, so this branch effectively
  // disallows cross-account invites in personal mode.
  if (g.ctx.orgId) {
    try {
      const clerk = await clerkClient()
      const orgMembers = await clerk.organizations.getOrganizationMembershipList({
        organizationId: g.ctx.orgId,
        limit: 200,
      })
      const inOrg = orgMembers.data.some(
        (m) => m.publicUserData?.userId === parsed.data.userId,
      )
      if (!inOrg) {
        return fail(
          "CONFLICT",
          "Invited user is not a member of this organization",
        )
      }
    } catch {
      return fail("INTERNAL", "Failed to verify org membership")
    }
  } else if (parsed.data.userId !== g.ctx.ownerId) {
    return fail(
      "CONFLICT",
      "Personal workspace cannot invite external users — switch to an organization first",
    )
  }

  await addGameMember(
    parsed.data.gameId,
    parsed.data.userId,
    parsed.data.gameRole,
    g.actor.userId,
  )

  await writeAudit(g.actor, {
    action: "game_member_invited",
    targetType: "game",
    targetId: parsed.data.gameId,
    details: { invited_user: parsed.data.userId, role: parsed.data.gameRole },
  })

  revalidate(parsed.data.gameId)
  return ok({ userId: parsed.data.userId })
}

/* -------------------------------------------------------------------------- */
/* Update a member's role                                                      */
/* -------------------------------------------------------------------------- */
export async function updateMemberRoleAction(
  input: UpdateRoleInput,
): Promise<ActionResult<{ userId: string }>> {
  const parsed = validate(UpdateRoleSchema, input)
  if (!parsed.ok) return parsed

  const g = await guard(parsed.data.gameId)
  if (!g.ok) return g.result

  // Block demoting the *last* owner — every game needs at least one.
  if (parsed.data.gameRole !== "owner") {
    const counts = await countGameMembersByRole(parsed.data.gameId)
    const currentRole = await getGameMembership(
      parsed.data.gameId,
      parsed.data.userId,
    )
    if (currentRole === "owner" && counts.owner <= 1) {
      return fail(
        "CONFLICT",
        "Cannot demote the only owner — promote another member first",
      )
    }
  }

  const ok2 = await updateGameMemberRole(
    parsed.data.gameId,
    parsed.data.userId,
    parsed.data.gameRole,
  )
  if (!ok2) {
    return fail("NOT_FOUND", "Member not found on this game")
  }

  await writeAudit(g.actor, {
    action: "game_member_role_changed",
    targetType: "game",
    targetId: parsed.data.gameId,
    details: { user: parsed.data.userId, role: parsed.data.gameRole },
  })

  revalidate(parsed.data.gameId)
  return ok({ userId: parsed.data.userId })
}

/* -------------------------------------------------------------------------- */
/* Remove a member                                                             */
/* -------------------------------------------------------------------------- */
export async function removeMemberAction(
  input: RemoveMemberInput,
): Promise<ActionResult<{ userId: string }>> {
  const parsed = validate(RemoveMemberSchema, input)
  if (!parsed.ok) return parsed

  const g = await guard(parsed.data.gameId)
  if (!g.ok) return g.result

  // Block removing the last owner.
  const counts = await countGameMembersByRole(parsed.data.gameId)
  const target = await getGameMembership(parsed.data.gameId, parsed.data.userId)
  if (target === "owner" && counts.owner <= 1) {
    return fail(
      "CONFLICT",
      "Cannot remove the only owner — promote another member first",
    )
  }

  const ok2 = await removeGameMember(parsed.data.gameId, parsed.data.userId)
  if (!ok2) {
    return fail("NOT_FOUND", "Member not found on this game")
  }

  await writeAudit(g.actor, {
    action: "game_member_removed",
    targetType: "game",
    targetId: parsed.data.gameId,
    details: { removed_user: parsed.data.userId },
  })

  revalidate(parsed.data.gameId)
  return ok({ userId: parsed.data.userId })
}
