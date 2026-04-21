/**
 * User model favorites operations.
 *
 * Purpose
 * -------
 * The dashboard (Studio) uses per-user model favorites (star models).
 * These are global per-user, independent of Channel scope.
 *
 * This module only reads/writes `user_model_favorites`.
 */

import { and, eq } from "drizzle-orm"
import { db } from "../drizzle"
import { user_model_favorites } from "../schema/schema"

// ----------------------------------------------------------------------------
// User favorites (star models).  Global per-user; independent of Channel.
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
