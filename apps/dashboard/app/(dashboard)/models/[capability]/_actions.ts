"use server"

import { revalidatePath } from "next/cache"
import {
  addFavorite,
  removeFavorite,
} from "@playkit/db"
import {
  fail,
  isActor,
  ok,
  requireActorPlatformRole,
  validate,
  writeAudit,
  type ActionResult,
} from "@playkit/console/server"
import {
  ToggleFavoriteSchema,
  type ToggleFavoriteInput,
} from "./_schemas"

// AI Studio is open to any developer+.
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

export async function addFavoriteAction(
  input: ToggleFavoriteInput,
): Promise<ActionResult<{ modelName: string }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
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
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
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
