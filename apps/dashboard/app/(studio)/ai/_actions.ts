"use server"

import { revalidatePath } from "next/cache"
import {
  addFavorite,
  getGamesByOwner,
  getProviderGroupById,
  removeFavorite,
  setBuildDefault,
  unsetBuildDefault,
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
  SetBuildDefaultModelSchema,
  ToggleFavoriteSchema,
  UnsetBuildDefaultModelSchema,
  type SetBuildDefaultModelInput,
  type ToggleFavoriteInput,
  type UnsetBuildDefaultModelInput,
} from "./_schemas"

// Studio AI is open to any developer+.  We do NOT require admin privileges
// here because the default-model binding is Build-scoped and the actor must
// own the Build regardless of role.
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

async function assertBuildOwnership(userId: string, buildId: string): Promise<boolean> {
  const games = await getGamesByOwner(userId)
  return games.some((g) => g.id === buildId)
}

export async function setBuildDefaultModelAction(
  input: SetBuildDefaultModelInput,
): Promise<ActionResult<{ buildId: string; capability: string; modelName: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(SetBuildDefaultModelSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const owns = await assertBuildOwnership(actor.userId, data.buildId)
    if (!owns) return fail("FORBIDDEN", "You do not own this Build.")

    const group = await getProviderGroupById(data.modelGroupId)
    if (!group) return fail("NOT_FOUND", "Model group not found.")

    await setBuildDefault({
      buildId: data.buildId,
      capability: data.capability,
      modelGroupId: data.modelGroupId,
      modelName: data.modelName,
      setBy: actor.userId,
    })

    await writeAudit(actor, {
      action: "studio_set_build_default_model",
      targetType: "build_default_model",
      targetId: `${data.buildId}:${data.capability}`,
      details: {
        buildId: data.buildId,
        capability: data.capability,
        modelGroupId: data.modelGroupId,
        modelName: data.modelName,
      },
    })

    revalidate()
    return ok({ buildId: data.buildId, capability: data.capability, modelName: data.modelName })
  } catch (err) {
    console.error("[STUDIO_AI] setBuildDefaultModelAction failed", err)
    return fail("INTERNAL", "Failed to apply default model.")
  }
}

export async function unsetBuildDefaultModelAction(
  input: UnsetBuildDefaultModelInput,
): Promise<ActionResult<{ buildId: string; capability: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(UnsetBuildDefaultModelSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const owns = await assertBuildOwnership(actor.userId, data.buildId)
    if (!owns) return fail("FORBIDDEN", "You do not own this Build.")

    await unsetBuildDefault(data.buildId, data.capability)

    await writeAudit(actor, {
      action: "studio_unset_build_default_model",
      targetType: "build_default_model",
      targetId: `${data.buildId}:${data.capability}`,
    })

    revalidate()
    return ok({ buildId: data.buildId, capability: data.capability })
  } catch (err) {
    console.error("[STUDIO_AI] unsetBuildDefaultModelAction failed", err)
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
