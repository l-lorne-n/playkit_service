/**
 * Title (Game Product) database operations
 *
 * A Title represents a game product that can have multiple channel versions (Games).
 * Each Title is owned by an organization (org_xxx) or user (user_xxx for personal workspace).
 */

import { eq, and, desc, sql, isNull, count as drizzleCount, inArray } from "drizzle-orm"
import { db } from "../drizzle"
import { titles, games } from "../schema/schema"
import { Title, Game } from "../types"
import type { DistributionChannel } from "./channel-types"

/**
 * Generate a unique title ID
 */
function generateTitleId(): string {
  return `title-${crypto.randomUUID()}`
}

/**
 * Create a new Title
 *
 * @param name - Display name of the title
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 * @param createdBy - User ID of the creator
 * @param description - Optional description
 */
export async function createTitle(
  name: string,
  ownerId: string,
  createdBy: string,
  description?: string | null
): Promise<Title> {
  const id = generateTitleId()

  const result = await db
    .insert(titles)
    .values({
      id,
      name,
      description: description || null,
      owner_id: ownerId,
      created_by: createdBy,
    })
    .returning()

  return result[0] as Title
}

/**
 * Get all titles owned by an organization or user
 *
 * @param ownerId - Organization ID or user ID
 */
export async function getTitlesByOwner(ownerId: string): Promise<Title[]> {
  const result = await db
    .select({
      id: titles.id,
      name: titles.name,
      description: titles.description,
      owner_id: titles.owner_id,
      created_by: titles.created_by,
      default_billing_mode: titles.default_billing_mode,
      default_enable_input_moderation: titles.default_enable_input_moderation,
      default_input_moderation_strategy: titles.default_input_moderation_strategy,
      default_enable_output_moderation: titles.default_enable_output_moderation,
      default_output_moderation_strategy: titles.default_output_moderation_strategy,
      icon: titles.icon,
      icon_url: titles.icon_url,
      created_at: titles.created_at,
      updated_at: titles.updated_at,
      deleted_at: titles.deleted_at,
      channel_count: sql<number>`COUNT(${games.id})::int`.as('channel_count'),
    })
    .from(titles)
    .leftJoin(games, and(eq(games.title_id, titles.id), isNull(games.deleted_at)))
    .where(and(eq(titles.owner_id, ownerId), isNull(titles.deleted_at)))
    .groupBy(titles.id)
    .orderBy(desc(titles.created_at))

  return result as Title[]
}

/**
 * Title with nested games for dashboard display
 */
export interface TitleWithGames extends Title {
  games: Game[]
}

/**
 * Get all titles with their games (channels) for dashboard
 *
 * @param ownerId - Organization ID or user ID
 */
export async function getTitlesWithGamesByOwner(ownerId: string): Promise<TitleWithGames[]> {
  // Get all titles
  const titlesResult = await db
    .select()
    .from(titles)
    .where(and(eq(titles.owner_id, ownerId), isNull(titles.deleted_at)))
    .orderBy(desc(titles.created_at))

  if (titlesResult.length === 0) return []

  // Get all games for these titles in one query
  const titleIds = titlesResult.map(t => t.id)
  const gamesResult = await db
    .select()
    .from(games)
    .where(and(inArray(games.title_id, titleIds), isNull(games.deleted_at)))
    .orderBy(
      sql`CASE ${games.channel_type}
        WHEN 'standalone' THEN 1
        WHEN 'steam_release' THEN 2
        WHEN 'steam_demo' THEN 3
        WHEN 'steam_playtest' THEN 4
        ELSE 99
      END`
    )

  // Group games by title_id
  const gamesByTitle = new Map<string, Game[]>()
  for (const game of gamesResult) {
    if (!game.title_id) continue
    const list = gamesByTitle.get(game.title_id) || []
    list.push(game as unknown as Game)
    gamesByTitle.set(game.title_id, list)
  }

  // Combine titles with their games
  return titlesResult.map(title => ({
    ...title,
    games: gamesByTitle.get(title.id) || [],
    channel_count: gamesByTitle.get(title.id)?.length || 0,
  })) as TitleWithGames[]
}

/**
 * Get a title by ID
 *
 * @param titleId - Title ID
 */
export async function getTitleById(titleId: string): Promise<Title | null> {
  const result = await db
    .select({
      id: titles.id,
      name: titles.name,
      description: titles.description,
      owner_id: titles.owner_id,
      created_by: titles.created_by,
      default_billing_mode: titles.default_billing_mode,
      default_enable_input_moderation: titles.default_enable_input_moderation,
      default_input_moderation_strategy: titles.default_input_moderation_strategy,
      default_enable_output_moderation: titles.default_enable_output_moderation,
      default_output_moderation_strategy: titles.default_output_moderation_strategy,
      icon: titles.icon,
      icon_url: titles.icon_url,
      created_at: titles.created_at,
      updated_at: titles.updated_at,
      deleted_at: titles.deleted_at,
      channel_count: sql<number>`COUNT(${games.id})::int`.as('channel_count'),
    })
    .from(titles)
    .leftJoin(games, and(eq(games.title_id, titles.id), isNull(games.deleted_at)))
    .where(and(eq(titles.id, titleId), isNull(titles.deleted_at)))
    .groupBy(titles.id)
    .limit(1)

  return (result[0] as Title) || null
}

/**
 * Get a title with its channel versions (games)
 *
 * @param titleId - Title ID
 */
export async function getTitleWithGames(titleId: string): Promise<Title | null> {
  // Get title
  const titleResult = await db
    .select()
    .from(titles)
    .where(and(eq(titles.id, titleId), isNull(titles.deleted_at)))
    .limit(1)

  const title = titleResult[0]
  if (!title) return null

  // Get games (channel versions)
  const gamesResult = await db
    .select()
    .from(games)
    .where(and(eq(games.title_id, titleId), isNull(games.deleted_at)))
    .orderBy(games.channel_type)

  return {
    ...title,
    games: gamesResult as unknown as Game[],
    channel_count: gamesResult.length,
  } as Title
}

/**
 * Update a title
 *
 * @param titleId - Title ID
 * @param data - Fields to update
 */
export async function updateTitle(
  titleId: string,
  data: Partial<Pick<Title,
    | 'name'
    | 'description'
    | 'default_billing_mode'
    | 'default_enable_input_moderation'
    | 'default_input_moderation_strategy'
    | 'default_enable_output_moderation'
    | 'default_output_moderation_strategy'
    | 'icon'
    | 'icon_url'
  >>
): Promise<Title> {
  const updateData: Record<string, unknown> = {
    updated_at: sql`NOW()`,
  }

  if (data.name !== undefined) {
    updateData.name = sql`COALESCE(${data.name}, name)`
  }
  if (data.description !== undefined) {
    updateData.description = sql`COALESCE(${data.description ?? null}, description)`
  }
  if (data.default_billing_mode !== undefined) {
    updateData.default_billing_mode = sql`COALESCE(${data.default_billing_mode ?? null}, default_billing_mode)`
  }
  if (data.default_enable_input_moderation !== undefined) {
    updateData.default_enable_input_moderation = sql`COALESCE(${data.default_enable_input_moderation ?? null}, default_enable_input_moderation)`
  }
  if (data.default_input_moderation_strategy !== undefined) {
    updateData.default_input_moderation_strategy = sql`COALESCE(${data.default_input_moderation_strategy ?? null}, default_input_moderation_strategy)`
  }
  if (data.default_enable_output_moderation !== undefined) {
    updateData.default_enable_output_moderation = sql`COALESCE(${data.default_enable_output_moderation ?? null}, default_enable_output_moderation)`
  }
  if (data.default_output_moderation_strategy !== undefined) {
    updateData.default_output_moderation_strategy = sql`COALESCE(${data.default_output_moderation_strategy ?? null}, default_output_moderation_strategy)`
  }
  if (data.icon !== undefined) {
    updateData.icon = sql`COALESCE(${data.icon ?? null}, icon)`
  }
  if (data.icon_url !== undefined) {
    updateData.icon_url = sql`COALESCE(${data.icon_url ?? null}, icon_url)`
  }

  const result = await db
    .update(titles)
    .set(updateData)
    .where(and(eq(titles.id, titleId), isNull(titles.deleted_at)))
    .returning()

  if (!result[0]) {
    throw new Error('Title not found')
  }

  return result[0] as Title
}

/**
 * Soft delete a title
 * Note: This will NOT delete the associated games. Handle them separately.
 *
 * @param titleId - Title ID
 */
export async function deleteTitle(titleId: string): Promise<void> {
  await db
    .update(titles)
    .set({
      deleted_at: sql`NOW()`,
      updated_at: sql`NOW()`,
    })
    .where(and(eq(titles.id, titleId), isNull(titles.deleted_at)))
}

/**
 * Get all games (channel versions) for a title
 *
 * @param titleId - Title ID
 */
export async function getGamesByTitle(titleId: string): Promise<Game[]> {
  const result = await db
    .select()
    .from(games)
    .where(and(eq(games.title_id, titleId), isNull(games.deleted_at)))
    .orderBy(games.channel_type)

  return result as unknown as Game[]
}

/**
 * Get a specific channel version of a title
 *
 * @param titleId - Title ID
 * @param channelType - Distribution channel type
 */
export async function getGameByTitleAndChannel(
  titleId: string,
  channelType: DistributionChannel
): Promise<Game | null> {
  const result = await db
    .select()
    .from(games)
    .where(
      and(
        eq(games.title_id, titleId),
        eq(games.channel_type, channelType),
        isNull(games.deleted_at)
      )
    )
    .limit(1)

  return (result[0] as unknown as Game) || null
}

/**
 * Check if a title has a specific channel version
 *
 * @param titleId - Title ID
 * @param channelType - Distribution channel type
 */
export async function titleHasChannel(
  titleId: string,
  channelType: DistributionChannel
): Promise<boolean> {
  const result = await db
    .select({ count: sql<number>`COUNT(*)::int` })
    .from(games)
    .where(
      and(
        eq(games.title_id, titleId),
        eq(games.channel_type, channelType),
        isNull(games.deleted_at)
      )
    )

  return result[0].count > 0
}

/**
 * Get channel types already used by a title
 *
 * @param titleId - Title ID
 */
export async function getUsedChannels(titleId: string): Promise<DistributionChannel[]> {
  const result = await db
    .selectDistinct({ channel_type: games.channel_type })
    .from(games)
    .where(and(eq(games.title_id, titleId), isNull(games.deleted_at)))

  return result.map(r => r.channel_type as DistributionChannel)
}

/**
 * Check if a user/organization owns a title
 *
 * @param titleId - Title ID
 * @param ownerId - Organization ID or user ID
 */
export async function isTitleOwner(titleId: string, ownerId: string): Promise<boolean> {
  const result = await db
    .select({ count: sql<number>`COUNT(*)::int` })
    .from(titles)
    .where(
      and(
        eq(titles.id, titleId),
        eq(titles.owner_id, ownerId),
        isNull(titles.deleted_at)
      )
    )

  return result[0].count > 0
}

/**
 * Transfer title ownership to another organization/user
 *
 * @param titleId - Title ID
 * @param newOwnerId - New owner ID
 */
export async function transferTitleOwnership(
  titleId: string,
  newOwnerId: string
): Promise<Title> {
  // Update title owner
  const titleResult = await db
    .update(titles)
    .set({
      owner_id: newOwnerId,
      updated_at: sql`NOW()`,
    })
    .where(and(eq(titles.id, titleId), isNull(titles.deleted_at)))
    .returning()

  if (!titleResult[0]) {
    throw new Error('Title not found')
  }

  // Also update all games under this title
  await db
    .update(games)
    .set({
      owner_id: newOwnerId,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(and(eq(games.title_id, titleId), isNull(games.deleted_at)))

  return titleResult[0] as Title
}
