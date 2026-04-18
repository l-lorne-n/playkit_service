/**
 * Build-scoped default model operations.
 *
 * Purpose
 * -------
 * The dashboard (Studio) needs *per-Build* default-model selections (e.g. Build
 * X uses `gpt-4o` as its text default, Build Y uses `claude-3-5`).  The existing
 * `default_model_mappings` / `model_reroutes` feature is *platform* level —
 * we leave it untouched for forward compatibility with the SDK + microbackend
 * resolution path.
 *
 * This module only reads/writes `build_default_models` and `user_model_favorites`.
 * All other existing call-sites keep working as before.
 */

import { and, eq, inArray, sql as drizzleSql } from "drizzle-orm"
import { db } from "../drizzle"
import { build_default_models, user_model_favorites } from "../schema/schema"

export type BuildCapability = "text" | "image" | "voice" | "3d"

export type BuildDefaultRow = {
  id: string
  buildId: string
  capability: BuildCapability
  modelGroupId: string
  modelName: string
  setBy: string
  createdAt: string
  updatedAt: string
}

function mapDefaultRow(r: typeof build_default_models.$inferSelect): BuildDefaultRow {
  return {
    id: r.id,
    buildId: r.build_id,
    capability: r.capability as BuildCapability,
    modelGroupId: r.model_group_id,
    modelName: r.model_name,
    setBy: r.set_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
}

/** Returns all default-model bindings for a single Build. */
export async function getBuildDefaults(buildId: string): Promise<BuildDefaultRow[]> {
  const rows = await db
    .select()
    .from(build_default_models)
    .where(eq(build_default_models.build_id, buildId))
  return rows.map(mapDefaultRow)
}

/** Bulk variant used by the Studio overview to show "Applied" chips per model row. */
export async function getBuildDefaultsForBuilds(
  buildIds: string[],
): Promise<BuildDefaultRow[]> {
  if (buildIds.length === 0) return []
  const rows = await db
    .select()
    .from(build_default_models)
    .where(inArray(build_default_models.build_id, buildIds))
  return rows.map(mapDefaultRow)
}

/** Returns the default model for a single (build, capability) pair, or null. */
export async function getBuildDefault(
  buildId: string,
  capability: BuildCapability,
): Promise<BuildDefaultRow | null> {
  const rows = await db
    .select()
    .from(build_default_models)
    .where(
      and(
        eq(build_default_models.build_id, buildId),
        eq(build_default_models.capability, capability),
      ),
    )
    .limit(1)
  return rows.length ? mapDefaultRow(rows[0]) : null
}

/** Upserts the default model for a (build, capability) pair. */
export async function setBuildDefault(input: {
  buildId: string
  capability: BuildCapability
  modelGroupId: string
  modelName: string
  setBy: string
}): Promise<BuildDefaultRow> {
  const now = drizzleSql`CURRENT_TIMESTAMP`
  const existing = await db
    .select({ id: build_default_models.id })
    .from(build_default_models)
    .where(
      and(
        eq(build_default_models.build_id, input.buildId),
        eq(build_default_models.capability, input.capability),
      ),
    )
    .limit(1)

  if (existing.length > 0) {
    const [row] = await db
      .update(build_default_models)
      .set({
        model_group_id: input.modelGroupId,
        model_name: input.modelName,
        set_by: input.setBy,
        updated_at: now,
      })
      .where(eq(build_default_models.id, existing[0].id))
      .returning()
    return mapDefaultRow(row)
  }

  const [row] = await db
    .insert(build_default_models)
    .values({
      build_id: input.buildId,
      capability: input.capability,
      model_group_id: input.modelGroupId,
      model_name: input.modelName,
      set_by: input.setBy,
    })
    .returning()
  return mapDefaultRow(row)
}

/** Deletes a (build, capability) default; idempotent. */
export async function unsetBuildDefault(
  buildId: string,
  capability: BuildCapability,
): Promise<boolean> {
  const result = await db
    .delete(build_default_models)
    .where(
      and(
        eq(build_default_models.build_id, buildId),
        eq(build_default_models.capability, capability),
      ),
    )
    .returning({ id: build_default_models.id })
  return result.length > 0
}

// ----------------------------------------------------------------------------
// User favorites (star models).  Global per-user; independent of Build.
// ----------------------------------------------------------------------------

export type FavoriteRow = {
  id: string
  userId: string
  modelName: string
  createdAt: string
}

function mapFavoriteRow(r: typeof user_model_favorites.$inferSelect): FavoriteRow {
  return {
    id: r.id,
    userId: r.user_id,
    modelName: r.model_name,
    createdAt: r.created_at,
  }
}

export async function listFavorites(userId: string): Promise<FavoriteRow[]> {
  const rows = await db
    .select()
    .from(user_model_favorites)
    .where(eq(user_model_favorites.user_id, userId))
  return rows.map(mapFavoriteRow)
}

export async function addFavorite(userId: string, modelName: string): Promise<FavoriteRow> {
  // Upsert-like: check first to keep return type deterministic.
  const existing = await db
    .select()
    .from(user_model_favorites)
    .where(
      and(
        eq(user_model_favorites.user_id, userId),
        eq(user_model_favorites.model_name, modelName),
      ),
    )
    .limit(1)
  if (existing.length > 0) return mapFavoriteRow(existing[0])

  const [row] = await db
    .insert(user_model_favorites)
    .values({ user_id: userId, model_name: modelName })
    .returning()
  return mapFavoriteRow(row)
}

export async function removeFavorite(userId: string, modelName: string): Promise<boolean> {
  const result = await db
    .delete(user_model_favorites)
    .where(
      and(
        eq(user_model_favorites.user_id, userId),
        eq(user_model_favorites.model_name, modelName),
      ),
    )
    .returning({ id: user_model_favorites.id })
  return result.length > 0
}
