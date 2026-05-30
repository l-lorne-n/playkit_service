"use server"

import { revalidatePath } from "next/cache"
import { clerkClient } from "@clerk/nextjs/server"
import {
  deleteGame,
  getGameById,
  getGameMembership,
  transferGameOwner,
  updateGame,
} from "@playkit/db"
import {
  fail,
  isActor,
  ok,
  requireActorPlatformRole,
  requireScopeAction,
  validate,
  writeAudit,
  type ActionResult,
  type Actor,
} from "@playkit/console/server"
import { getOwnerContext } from "@/utils/owner"
import {
  DeleteGameSchema,
  TransferGameSchema,
  UpdateGameSettingsSchema,
  type DeleteGameInput,
  type TransferGameInput,
  type UpdateGameSettingsInput,
} from "./_schemas"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

type GuardOk = {
  ok: true
  actor: Actor
  ctx: Awaited<ReturnType<typeof getOwnerContext>>
  game: NonNullable<Awaited<ReturnType<typeof getGameById>>>
  myGameRole: Awaited<ReturnType<typeof getGameMembership>>
}
type GuardFail = { ok: false; result: ActionResult<never> }

async function guard(gameId: string): Promise<GuardOk | GuardFail> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor))
    return { ok: false, result: actor as ActionResult<never> }

  const ctx = await getOwnerContext()
  const game = await getGameById(gameId)
  if (!game) {
    return { ok: false, result: fail("NOT_FOUND", "Game not found") }
  }
  const gameOwner = game.owner_id ?? game.user_id
  if (gameOwner !== ctx.ownerId) {
    return {
      ok: false,
      result: fail("FORBIDDEN", "Game is not owned by your workspace"),
    }
  }

  const myGameRole = await getGameMembership(gameId, actor.userId)
  return { ok: true, actor, ctx, game, myGameRole }
}

function revalidate(gameId: string) {
  revalidatePath(`/games/${gameId}/settings`)
}

export async function updateGameSettingsAction(
  input: UpdateGameSettingsInput,
): Promise<ActionResult<{ gameId: string }>> {
  const parsed = validate(UpdateGameSettingsSchema, input)
  if (!parsed.ok) return parsed

  const g = await guard(parsed.data.gameId)
  if (!g.ok) return g.result
  const denial = requireScopeAction(
    { userId: g.actor.userId, orgRole: g.ctx.orgRole, gameRole: g.myGameRole },
    "game:edit",
    { gameId: parsed.data.gameId },
  )
  if (denial) return denial

  try {
    await updateGame(parsed.data.gameId, {
      name: parsed.data.name,
      description: parsed.data.description,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Update failed"
    return fail("INTERNAL", message)
  }

  await writeAudit(g.actor, {
    action: "game_settings_updated",
    targetType: "game",
    targetId: parsed.data.gameId,
    details: { name: parsed.data.name },
  })

  revalidate(parsed.data.gameId)
  return ok({ gameId: parsed.data.gameId })
}

export async function transferGameAction(
  input: TransferGameInput,
): Promise<ActionResult<{ gameId: string; toOwnerId: string }>> {
  const parsed = validate(TransferGameSchema, input)
  if (!parsed.ok) return parsed

  const g = await guard(parsed.data.gameId)
  if (!g.ok) return g.result
  const denial = requireScopeAction(
    { userId: g.actor.userId, orgRole: g.ctx.orgRole, gameRole: g.myGameRole },
    "game:transfer",
    { gameId: parsed.data.gameId },
  )
  if (denial) return denial
  if (parsed.data.confirmName.trim() !== g.game.name) {
    return fail("VALIDATION", "Confirmation text does not match game name")
  }
  const fromOwnerId = g.game.owner_id ?? g.game.user_id
  if (fromOwnerId === parsed.data.toOwnerId) {
    return fail("VALIDATION", "Source and destination workspace are the same")
  }

  // Verify the caller actually belongs to the destination workspace:
  // either it's their personal workspace (toOwnerId === their userId) or
  // they're a member of that Clerk organization.
  const destIsPersonal = parsed.data.toOwnerId === g.actor.userId
  if (!destIsPersonal) {
    if (!parsed.data.toOwnerId.startsWith("org_")) {
      return fail("VALIDATION", "Invalid destination workspace")
    }
    try {
      const clerk = await clerkClient()
      const memberships =
        await clerk.users.getOrganizationMembershipList({
          userId: g.actor.userId,
          limit: 200,
        })
      const inDest = memberships.data.some(
        (m) => m.organization.id === parsed.data.toOwnerId,
      )
      if (!inDest) {
        return fail(
          "FORBIDDEN",
          "You aren't a member of the destination workspace",
        )
      }
    } catch {
      return fail("INTERNAL", "Failed to verify destination workspace membership")
    }
  }

  try {
    await transferGameOwner(
      parsed.data.gameId,
      fromOwnerId,
      parsed.data.toOwnerId,
      g.actor.userId,
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : "Transfer failed"
    return fail("INTERNAL", message)
  }

  await writeAudit(g.actor, {
    action: "game_transferred",
    targetType: "game",
    targetId: parsed.data.gameId,
    details: { from: fromOwnerId, to: parsed.data.toOwnerId },
  })

  // After a transfer the page itself is no longer in this owner's scope —
  // revalidate the surrounding shells so the sidebar list refreshes.
  revalidatePath("/")
  revalidate(parsed.data.gameId)
  return ok({ gameId: parsed.data.gameId, toOwnerId: parsed.data.toOwnerId })
}

export async function deleteGameAction(
  input: DeleteGameInput,
): Promise<ActionResult<{ gameId: string }>> {
  const parsed = validate(DeleteGameSchema, input)
  if (!parsed.ok) return parsed

  const g = await guard(parsed.data.gameId)
  if (!g.ok) return g.result
  const denial = requireScopeAction(
    { userId: g.actor.userId, orgRole: g.ctx.orgRole, gameRole: g.myGameRole },
    "game:delete",
    { gameId: parsed.data.gameId },
  )
  if (denial) return denial
  if (parsed.data.confirmName.trim() !== g.game.name) {
    return fail("VALIDATION", "Confirmation text does not match game name")
  }

  try {
    await deleteGame(parsed.data.gameId, g.ctx.ownerId)
  } catch (err) {
    const message = err instanceof Error ? err.message : "Delete failed"
    return fail("INTERNAL", message)
  }

  await writeAudit(g.actor, {
    action: "game_deleted",
    targetType: "game",
    targetId: parsed.data.gameId,
    details: { name: g.game.name },
  })

  revalidatePath("/")
  revalidate(parsed.data.gameId)
  return ok({ gameId: parsed.data.gameId })
}
