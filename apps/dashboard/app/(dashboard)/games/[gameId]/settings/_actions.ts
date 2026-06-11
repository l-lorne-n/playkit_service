"use server"

import { revalidatePath } from "next/cache"
import { clerkClient } from "@clerk/nextjs/server"
import { del, put } from "@vercel/blob"
import {
  deleteGame,
  getGameById,
  getGameMembership,
  transferGameOwner,
  updateGame,
  updateGameBranding,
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
  GameIdOnlySchema,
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
  const gameOwner = game.owner_id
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

const BRANDING_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"])
const BRANDING_MAX_BYTES = { icon: 2 * 1024 * 1024, promo: 8 * 1024 * 1024 }

function blobExt(type: string) {
  return type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg"
}

async function deleteOldBlob(url: string | null | undefined) {
  if (!url || !url.includes(".blob.vercel-storage.com")) return
  try {
    await del(url)
  } catch {
    // Replacing the reference is what matters; orphaned blobs are harmless.
  }
}

/**
 * Upload / clear the game's branding assets (logo + promo key art) on Vercel
 * Blob and persist the URLs. FormData fields: `gameId`, optional files `icon`
 * and `promo`, optional flags `removeIcon` / `removePromo` = "1".
 */
export async function updateGameBrandingAction(
  formData: FormData,
): Promise<ActionResult<{ gameId: string }>> {
  const gameId = formData.get("gameId")
  const idParsed = validate(GameIdOnlySchema, { gameId })
  if (!idParsed.ok) return idParsed

  const g = await guard(idParsed.data.gameId)
  if (!g.ok) return g.result
  const denial = requireScopeAction(
    { userId: g.actor.userId, orgRole: g.ctx.orgRole, gameRole: g.myGameRole },
    "game:edit",
    { gameId: idParsed.data.gameId },
  )
  if (denial) return denial

  const updates: { icon_url?: string | null; promo_image_url?: string | null } = {}
  const uploaded: string[] = []

  try {
    for (const kind of ["icon", "promo"] as const) {
      const field = kind === "icon" ? "icon_url" : "promo_image_url"
      const oldUrl = kind === "icon" ? g.game.icon_url : g.game.promo_image_url
      const file = formData.get(kind)
      const remove = formData.get(kind === "icon" ? "removeIcon" : "removePromo") === "1"

      if (file instanceof File && file.size > 0) {
        if (!BRANDING_IMAGE_TYPES.has(file.type)) {
          return fail("VALIDATION", "Images must be PNG, JPEG, or WebP")
        }
        if (file.size > BRANDING_MAX_BYTES[kind]) {
          return fail(
            "VALIDATION",
            `Image too large (max ${BRANDING_MAX_BYTES[kind] / 1024 / 1024}MB)`,
          )
        }
        const blob = await put(
          `games/${idParsed.data.gameId}/${kind}.${blobExt(file.type)}`,
          file,
          { access: "public", addRandomSuffix: true },
        )
        uploaded.push(blob.url)
        updates[field] = blob.url
      } else if (remove) {
        updates[field] = null
      }
    }

    if (Object.keys(updates).length === 0) {
      return ok({ gameId: idParsed.data.gameId })
    }

    await updateGameBranding(idParsed.data.gameId, updates)

    // Only after the DB points at the new assets, drop the replaced ones.
    if (updates.icon_url !== undefined) await deleteOldBlob(g.game.icon_url)
    if (updates.promo_image_url !== undefined) await deleteOldBlob(g.game.promo_image_url)
  } catch (err) {
    // The DB never referenced the fresh uploads — clean them up.
    await Promise.all(uploaded.map((url) => deleteOldBlob(url)))
    const message = err instanceof Error ? err.message : "Update failed"
    return fail("INTERNAL", message)
  }

  await writeAudit(g.actor, {
    action: "game_branding_updated",
    targetType: "game",
    targetId: idParsed.data.gameId,
    details: {
      icon: updates.icon_url !== undefined,
      promo: updates.promo_image_url !== undefined,
    },
  })

  revalidate(idParsed.data.gameId)
  return ok({ gameId: idParsed.data.gameId })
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
  const fromOwnerId = g.game.owner_id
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
