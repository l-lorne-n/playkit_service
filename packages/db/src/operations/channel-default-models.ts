/**
 * Channel-scoped default model operations.
 *
 * Purpose
 * -------
 * The dashboard (Studio) needs *per-Channel* default-model selections (e.g.
 * Channel X uses `gpt-4o` as its text default, Channel Y uses `claude-3-5`).
 * The existing `default_model_mappings` / `model_reroutes` feature is *platform*
 * level — we leave it untouched for forward compatibility with the SDK +
 * microbackend resolution path.
 *
 * This module only reads/writes `channel_default_models` and `user_model_favorites`.
 * All other existing call-sites keep working as before.
 */

import { and, eq, inArray, sql as drizzleSql } from "drizzle-orm"
import { db } from "../drizzle"
import { channel_default_models, user_model_favorites } from "../schema/schema"

export type Capability = "text" | "image" | "voice" | "3d"

export type ChannelDefaultRow = {
  id: string
  channelId: string
  capability: Capability
  modelGroupId: string
  modelName: string
  setBy: string
  createdAt: string
  updatedAt: string
}

function mapDefaultRow(r: typeof channel_default_models.$inferSelect): ChannelDefaultRow {
  return {
    id: r.id,
    channelId: r.channel_id,
    capability: r.capability as Capability,
    modelGroupId: r.model_group_id,
    modelName: r.model_name,
    setBy: r.set_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
}

export async function getChannelDefaults(channelId: string): Promise<ChannelDefaultRow[]> {
  const rows = await db
    .select()
    .from(channel_default_models)
    .where(eq(channel_default_models.channel_id, channelId))
  return rows.map(mapDefaultRow)
}

export async function getChannelDefaultsForChannels(
  channelIds: string[],
): Promise<ChannelDefaultRow[]> {
  if (channelIds.length === 0) return []
  const rows = await db
    .select()
    .from(channel_default_models)
    .where(inArray(channel_default_models.channel_id, channelIds))
  return rows.map(mapDefaultRow)
}

export async function getChannelDefault(
  channelId: string,
  capability: Capability,
): Promise<ChannelDefaultRow | null> {
  const rows = await db
    .select()
    .from(channel_default_models)
    .where(
      and(
        eq(channel_default_models.channel_id, channelId),
        eq(channel_default_models.capability, capability),
      ),
    )
    .limit(1)
  return rows.length ? mapDefaultRow(rows[0]) : null
}

export async function setChannelDefault(input: {
  channelId: string
  capability: Capability
  modelGroupId: string
  modelName: string
  setBy: string
}): Promise<ChannelDefaultRow> {
  const now = drizzleSql`CURRENT_TIMESTAMP`
  const existing = await db
    .select({ id: channel_default_models.id })
    .from(channel_default_models)
    .where(
      and(
        eq(channel_default_models.channel_id, input.channelId),
        eq(channel_default_models.capability, input.capability),
      ),
    )
    .limit(1)

  if (existing.length > 0) {
    const [row] = await db
      .update(channel_default_models)
      .set({
        model_group_id: input.modelGroupId,
        model_name: input.modelName,
        set_by: input.setBy,
        updated_at: now,
      })
      .where(eq(channel_default_models.id, existing[0].id))
      .returning()
    return mapDefaultRow(row)
  }

  const [row] = await db
    .insert(channel_default_models)
    .values({
      channel_id: input.channelId,
      capability: input.capability,
      model_group_id: input.modelGroupId,
      model_name: input.modelName,
      set_by: input.setBy,
    })
    .returning()
  return mapDefaultRow(row)
}

export async function unsetChannelDefault(
  channelId: string,
  capability: Capability,
): Promise<boolean> {
  const result = await db
    .delete(channel_default_models)
    .where(
      and(
        eq(channel_default_models.channel_id, channelId),
        eq(channel_default_models.capability, capability),
      ),
    )
    .returning({ id: channel_default_models.id })
  return result.length > 0
}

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
