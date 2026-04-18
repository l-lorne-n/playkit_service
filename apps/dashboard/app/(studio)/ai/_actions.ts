"use server"

import { revalidatePath } from "next/cache"
import {
  addFavorite,
  getGamesByOwner,
  getProviderGroupById,
  removeFavorite,
  setChannelDefault,
  unsetChannelDefault,
} from "@playkit/db"
import {
  fail,
  isActor,
  ok,
  requireActorRole,
  validate,
  writeAudit,
  type ActionResult,
} from "@playkit/console/server"
import {
  SetChannelDefaultModelSchema,
  ToggleFavoriteSchema,
  UnsetChannelDefaultModelSchema,
  type SetChannelDefaultModelInput,
  type ToggleFavoriteInput,
  type UnsetChannelDefaultModelInput,
} from "./_schemas"

// Studio AI is open to any developer+.  We do NOT require admin privileges
// here because the default-model binding is Channel-scoped and the actor must
// own the Channel regardless of role.
const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

function revalidate() {
  revalidatePath("/ai")
}

async function assertChannelOwnership(userId: string, channelId: string): Promise<boolean> {
  const games = await getGamesByOwner(userId)
  return games.some((g) => g.id === channelId)
}

export async function setChannelDefaultModelAction(
  input: SetChannelDefaultModelInput,
): Promise<ActionResult<{ channelId: string; capability: string; modelName: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(SetChannelDefaultModelSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const owns = await assertChannelOwnership(actor.userId, data.channelId)
    if (!owns) return fail("FORBIDDEN", "You do not own this Channel.")

    const group = await getProviderGroupById(data.modelGroupId)
    if (!group) return fail("NOT_FOUND", "Model group not found.")

    await setChannelDefault({
      channelId: data.channelId,
      capability: data.capability,
      modelGroupId: data.modelGroupId,
      modelName: data.modelName,
      setBy: actor.userId,
    })

    await writeAudit(actor, {
      action: "studio_set_channel_default_model",
      targetType: "channel_default_model",
      targetId: `${data.channelId}:${data.capability}`,
      details: {
        channelId: data.channelId,
        capability: data.capability,
        modelGroupId: data.modelGroupId,
        modelName: data.modelName,
      },
    })

    revalidate()
    return ok({ channelId: data.channelId, capability: data.capability, modelName: data.modelName })
  } catch (err) {
    console.error("[STUDIO_AI] setChannelDefaultModelAction failed", err)
    return fail("INTERNAL", "Failed to apply default model.")
  }
}

export async function unsetChannelDefaultModelAction(
  input: UnsetChannelDefaultModelInput,
): Promise<ActionResult<{ channelId: string; capability: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(UnsetChannelDefaultModelSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const owns = await assertChannelOwnership(actor.userId, data.channelId)
    if (!owns) return fail("FORBIDDEN", "You do not own this Channel.")

    await unsetChannelDefault(data.channelId, data.capability)

    await writeAudit(actor, {
      action: "studio_unset_channel_default_model",
      targetType: "channel_default_model",
      targetId: `${data.channelId}:${data.capability}`,
    })

    revalidate()
    return ok({ channelId: data.channelId, capability: data.capability })
  } catch (err) {
    console.error("[STUDIO_AI] unsetChannelDefaultModelAction failed", err)
    return fail("INTERNAL", "Failed to remove default model.")
  }
}

export async function addFavoriteAction(
  input: ToggleFavoriteInput,
): Promise<ActionResult<{ modelName: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(ToggleFavoriteSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await addFavorite(actor.userId, data.modelName)
    await writeAudit(actor, {
      action: "studio_add_favorite_model",
      targetType: "user_model_favorite",
      targetId: data.modelName,
    })
    revalidate()
    return ok({ modelName: data.modelName })
  } catch (err) {
    console.error("[STUDIO_AI] addFavoriteAction failed", err)
    return fail("INTERNAL", "Failed to favorite model.")
  }
}

export async function removeFavoriteAction(
  input: ToggleFavoriteInput,
): Promise<ActionResult<{ modelName: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(ToggleFavoriteSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await removeFavorite(actor.userId, data.modelName)
    await writeAudit(actor, {
      action: "studio_remove_favorite_model",
      targetType: "user_model_favorite",
      targetId: data.modelName,
    })
    revalidate()
    return ok({ modelName: data.modelName })
  } catch (err) {
    console.error("[STUDIO_AI] removeFavoriteAction failed", err)
    return fail("INTERNAL", "Failed to remove favorite.")
  }
}
