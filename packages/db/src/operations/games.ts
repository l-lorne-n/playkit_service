// 游戏管理相关功能
import { eq, and, or, desc, asc, sql, isNull, isNotNull, ne, ilike, count } from "drizzle-orm"
import { db } from "../drizzle"
import { games, titles, game_transfers } from "../schema/schema"
import { Game, GameTransfer, Title } from "../types"
import { createAdminAction } from "./admin"
import { sanitizeSearchInput, validatePaginationParams } from "../input-sanitizer"
import { encryptApiKey, decryptApiKey } from "../encryption"
import type { DistributionChannel } from "./channel-types"
import { isValidChannel } from "./channel-types"
import { toNumericString, NUMERIC_PRECISION } from "../schema/custom-types"
import * as Sentry from "@sentry/nextjs"

export async function createGame(name: string, userId: string, description?: string | null): Promise<Game> {
  const gameResult = await db
    .insert(games)
    .values({
      name,
      user_id: userId,
      description: description || null,
    })
    .returning()

  const game = gameResult[0] as any as Game

  return game
}

export async function updateGame(gameId: string, data: { name: string; description?: string | null }, adminUserId?: string): Promise<Game> {
  // If not an admin action, check if game is hosted
  if (!adminUserId) {
    const game = await getGameById(gameId)
    if (game?.is_hosted) {
      throw new Error("Game is currently hosted by the platform. Cannot update game.")
    }
  }

  const gameResult = await db
    .update(games)
    .set({
      name: data.name,
      description: data.description || null,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(games.id, gameId))
    .returning()

  const game = gameResult[0] as any as Game

  // 记录管理员操作
  if (adminUserId) {
    await createAdminAction(adminUserId, "update_game", "game", gameId, {
      old_name: game.name,
      new_name: data.name,
    })
  }

  return game
}

export async function updateGameDiscountRate(gameId: string, discountRate: number, adminUserId: string): Promise<Game> {
  // Validate discount rate
  if (discountRate < 0.01 || discountRate > 10.0) {
    throw new Error("Discount rate must be between 0.01 and 10.00")
  }

  const gameResult = await db
    .update(games)
    .set({
      discount_rate: toNumericString(discountRate, NUMERIC_PRECISION.RATE_3_2),
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(games.id, gameId))
    .returning()

  const game = gameResult[0] as any as Game

  if (!game) {
    throw new Error("Game not found")
  }

  // 记录管理员操作
  await createAdminAction(adminUserId, "update_game_discount_rate", "game", gameId, {
    old_discount_rate: game.discount_rate,
    new_discount_rate: discountRate,
  })

  return game
}

/**
 * Soft delete a game
 * @param gameId - Game ID
 * @param ownerId - Organization ID or user ID (for ownership verification)
 * @param adminUserId - Admin user ID (if admin action, bypasses ownership check)
 */
export async function deleteGame(gameId: string, ownerId?: string, adminUserId?: string): Promise<void> {
  // 获取游戏信息用于记录
  const gameInfoResult = await db
    .select()
    .from(games)
    .where(and(eq(games.id, gameId), isNull(games.deleted_at)))
    .limit(1)

  const gameInfo = gameInfoResult[0] as any as Game | undefined

  if (!gameInfo) {
    throw new Error("Game not found or already deleted.")
  }

  // If not an admin action, check restrictions for regular users
  if (!adminUserId) {
    // Check if game is suspended or hosted - regular users cannot delete
    if (gameInfo.is_suspended) {
      throw new Error("Cannot delete suspended game. Contact support for assistance.")
    }
    if (gameInfo.is_hosted) {
      throw new Error("Cannot delete hosted game. Contact support for assistance.")
    }

    // Ensure owner has access to the game
    if (gameInfo.owner_id !== ownerId) {
      throw new Error("Game not found or access denied.")
    }
  }

  // Perform soft delete
  if (ownerId && !adminUserId) {
    // Regular owner deleting their game
    await db
      .update(games)
      .set({ deleted_at: sql`CURRENT_TIMESTAMP` })
      .where(and(eq(games.id, gameId), eq(games.owner_id, ownerId), isNull(games.deleted_at)))
  } else {
    // Admin deleting any game
    await db
      .update(games)
      .set({ deleted_at: sql`CURRENT_TIMESTAMP` })
      .where(and(eq(games.id, gameId), isNull(games.deleted_at)))
  }

  // 记录管理员操作
  if (adminUserId && gameInfo) {
    await createAdminAction(adminUserId, "delete_game", "game", gameId, {
      game_name: gameInfo.name,
      original_owner_id: gameInfo.owner_id,
      original_user_id: gameInfo.user_id,
    })
  }
}

export async function suspendGame(gameId: string, adminUserId: string, reason: string): Promise<Game> {
  const gameResult = await db
    .update(games)
    .set({
      is_suspended: true,
      suspended_by: adminUserId,
      suspended_at: sql`CURRENT_TIMESTAMP`,
      suspension_reason: reason,
    })
    .where(eq(games.id, gameId))
    .returning()

  const game = gameResult[0] as any as Game

  // 记录管理员操作
  await createAdminAction(adminUserId, "suspend_game", "game", gameId, {
    reason,
  })

  return game
}

export async function unsuspendGame(gameId: string, adminUserId: string): Promise<Game> {
  const gameResult = await db
    .update(games)
    .set({
      is_suspended: false,
      suspended_by: null,
      suspended_at: null,
      suspension_reason: null,
    })
    .where(eq(games.id, gameId))
    .returning()

  const game = gameResult[0] as any as Game

  // 记录管理员操作
  await createAdminAction(adminUserId, "unsuspend_game", "game", gameId, {})

  return game
}

// Modified function for hosting with optional token revocation
export async function hostGame(
  gameId: string,
  adminUserId: string,
  reason: string,
  revokeTokens = false,
): Promise<Game> {
  const gameResult = await db
    .update(games)
    .set({
      is_hosted: true,
      hosted_by: adminUserId,
      hosted_at: sql`CURRENT_TIMESTAMP`,
      hosting_reason: reason,
    })
    .where(eq(games.id, gameId))
    .returning()

  const game = gameResult[0] as any as Game

  let revokedTokensCount = 0
  if (revokeTokens) {
    // Import revokeDeveloperTokens function from tokens module
    const { revokeDeveloperTokens } = await import("./tokens")
    revokedTokensCount = await revokeDeveloperTokens(gameId, adminUserId)
  }

  // 记录管理员操作
  await createAdminAction(adminUserId, "host_game", "game", gameId, {
    reason,
    revoke_tokens: revokeTokens,
    revoked_tokens_count: revokedTokensCount,
  })

  return game
}

export async function unhostGame(gameId: string, adminUserId: string): Promise<Game> {
  const gameResult = await db
    .update(games)
    .set({
      is_hosted: false,
      hosted_by: null,
      hosted_at: null,
      hosting_reason: null,
    })
    .where(eq(games.id, gameId))
    .returning()

  const game = gameResult[0] as any as Game

  // 记录管理员操作
  await createAdminAction(adminUserId, "unhost_game", "game", gameId, {})

  return game
}

/**
 * 管理员启用游戏的Steam鉴权
 */
export async function enableGameSteamAuth(
  gameId: string,
  adminUserId: string,
): Promise<Game> {
  const gameResult = await db
    .update(games)
    .set({
      enable_steam_auth: true,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(games.id, gameId))
    .returning()

  const game = gameResult[0] as any as Game
  if (!game) {
    throw new Error("Game not found")
  }

  // 记录管理员操作
  await createAdminAction(adminUserId, "enable_steam_auth", "game", gameId, {})

  return game
}

/**
 * 管理员禁用游戏的Steam鉴权
 */
export async function disableGameSteamAuth(
  gameId: string,
  adminUserId: string,
): Promise<Game> {
  const gameResult = await db
    .update(games)
    .set({
      enable_steam_auth: false,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(games.id, gameId))
    .returning()

  const game = gameResult[0] as any as Game
  if (!game) {
    throw new Error("Game not found")
  }

  // 记录管理员操作
  await createAdminAction(adminUserId, "disable_steam_auth", "game", gameId, {})

  return game
}

export async function getGames(userId: string): Promise<Game[]> {
  return await db
    .select()
    .from(games)
    .where(and(eq(games.user_id, userId), isNull(games.deleted_at)))
    .orderBy(desc(games.created_at)) as any as Game[]
}

export async function getAllGames(filters: {
  page: number
  limit: number
  search: string
}): Promise<{ games: Game[]; total: number }> {
  // 使用输入清理和验证函数
  const { page: validPage, limit: validLimit } = validatePaginationParams(filters.page, filters.limit)
  const cleanSearch = sanitizeSearchInput(filters.search)
  const offset = (validPage - 1) * validLimit

  try {
    console.log(`[DATABASE] getAllGames called with:`, {
      originalPage: filters.page,
      originalLimit: filters.limit,
      originalSearch: filters.search,
      validPage,
      validLimit,
      cleanSearch,
      offset,
    })

    let gamesResult: Game[]
    let total: number

    if (cleanSearch && cleanSearch.trim()) {
      // 有搜索条件 - 使用清理后的搜索字符串
      const searchPattern = `%${cleanSearch.trim()}%`

      gamesResult = await db
        .select()
        .from(games)
        .where(
          and(
            or(
              ilike(games.name, searchPattern),
              ilike(games.user_id, searchPattern)
            ),
            isNull(games.deleted_at)
          )
        )
        .orderBy(desc(games.created_at))
        .limit(validLimit)
        .offset(offset) as any as Game[]

      const countResult = await db
        .select({ count: count() })
        .from(games)
        .where(
          and(
            or(
              ilike(games.name, searchPattern),
              ilike(games.user_id, searchPattern)
            ),
            isNull(games.deleted_at)
          )
        )

      total = Number(countResult[0]?.count || 0)
    } else {
      // 无搜索条件
      gamesResult = await db
        .select()
        .from(games)
        .where(isNull(games.deleted_at))
        .orderBy(desc(games.created_at))
        .limit(validLimit)
        .offset(offset) as any as Game[]

      const countResult = await db
        .select({ count: count() })
        .from(games)
        .where(isNull(games.deleted_at))

      total = Number(countResult[0]?.count || 0)
    }

    console.log(`[DATABASE] getAllGames result:`, {
      gamesCount: gamesResult.length,
      total,
      firstGame: gamesResult[0] || null,
    })

    return { games: gamesResult, total }
  } catch (error) {
    console.error("[DATABASE] Error in getAllGames:", error)
    throw error
  }
}

/**
 * Get a game by ID, optionally filtered by owner
 * @param gameId - Game ID
 * @param ownerId - Optional: Organization ID (org_xxx) or user ID (user_xxx) to filter by ownership
 */
export async function getGame(gameId: string, ownerId?: string): Promise<Game | null> {
  if (ownerId) {
    const gameResult = await db
      .select()
      .from(games)
      .where(and(eq(games.id, gameId), eq(games.owner_id, ownerId), isNull(games.deleted_at)))
      .limit(1)

    return (gameResult[0] as any as Game) || null
  } else {
    const gameResult = await db
      .select()
      .from(games)
      .where(and(eq(games.id, gameId), isNull(games.deleted_at)))
      .limit(1)

    return (gameResult[0] as any as Game) || null
  }
}

/**
 * Alias for getGame
 * @param gameId - Game ID
 * @param ownerId - Optional: Organization ID (org_xxx) or user ID (user_xxx) to filter by ownership
 */
export async function getGameById(gameId: string, ownerId?: string): Promise<Game | null> {
  return getGame(gameId, ownerId)
}

// New function to check if a user is the developer of a specific game
export async function isGameDeveloper(userId: string, gameId: string): Promise<boolean> {
  const game = await getGameById(gameId)
  return game?.user_id === userId
}

// Game transfer functions
export async function createGameTransfer(
  gameId: string,
  fromUserId: string,
  toUserId: string,
  transferredBy: string,
  reason?: string,
): Promise<GameTransfer> {
  const transferResult = await db
    .insert(game_transfers)
    .values({
      game_id: gameId,
      from_user_id: fromUserId,
      to_user_id: toUserId,
      transferred_by: transferredBy,
      transfer_reason: reason || null,
    })
    .returning()

  const transfer = transferResult[0] as any as GameTransfer

  // 更新游戏所有者
  await db
    .update(games)
    .set({
      user_id: toUserId,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(games.id, gameId))

  // 记录管理员操作
  await createAdminAction(transferredBy, "transfer_game", "game", gameId, {
    from_user_id: fromUserId,
    to_user_id: toUserId,
    reason,
  })

  return transfer
}

/**
 * Transfer a game between owner workspaces (org → org, org → personal, etc.).
 *
 * Multi-tenant model uses `games.owner_id`, not the legacy `games.user_id`;
 * this flips owner_id, writes an audit row to game_transfers, and — to keep
 * the transferring user from being locked out of a game they used to manage
 * implicitly via org:admin — inserts a `game_members.role='owner'` row for
 * them if they don't already have one. Existing game_members rows persist
 * across the transfer (the table is keyed by game_id, not owner).
 *
 * All steps run inside one transaction so the owner flip + audit + safety
 * net commit together or not at all.
 */
export async function transferGameOwner(
  gameId: string,
  fromOwnerId: string,
  toOwnerId: string,
  transferredByUserId: string,
  reason?: string,
): Promise<GameTransfer> {
  if (fromOwnerId === toOwnerId) {
    throw new Error("Source and destination workspace are the same")
  }

  const { game_members } = await import("../schema/schema")

  return await db.transaction(async (tx) => {
    const gameRows = await tx
      .select()
      .from(games)
      .where(and(eq(games.id, gameId), isNull(games.deleted_at)))
      .limit(1)

    const game = gameRows[0] as unknown as Game | undefined
    if (!game) throw new Error("Game not found or already deleted")
    if (game.owner_id !== fromOwnerId) {
      throw new Error("Game is not owned by the source workspace")
    }
    if (game.is_hosted) {
      throw new Error("Game is currently hosted by the platform. Cannot transfer.")
    }
    if (game.is_suspended) {
      throw new Error("Cannot transfer a suspended game. Contact support.")
    }

    await tx
      .update(games)
      .set({ owner_id: toOwnerId, updated_at: sql`CURRENT_TIMESTAMP` })
      .where(eq(games.id, gameId))

    const transferRows = await tx
      .insert(game_transfers)
      .values({
        game_id: gameId,
        from_user_id: fromOwnerId,
        to_user_id: toOwnerId,
        transferred_by: transferredByUserId,
        transfer_reason: reason || null,
      })
      .returning()

    const existingMembership = await tx
      .select({ id: game_members.id })
      .from(game_members)
      .where(
        and(
          eq(game_members.game_id, gameId),
          eq(game_members.user_id, transferredByUserId),
        ),
      )
      .limit(1)

    if (existingMembership.length === 0) {
      await tx.insert(game_members).values({
        game_id: gameId,
        user_id: transferredByUserId,
        game_role: "owner",
        invited_by: transferredByUserId,
      })
    }

    return transferRows[0] as unknown as GameTransfer
  })
}

export async function getGameTransfers(gameId: string): Promise<GameTransfer[]> {
  return await db
    .select()
    .from(game_transfers)
    .where(eq(game_transfers.game_id, gameId))
    .orderBy(desc(game_transfers.created_at)) as any as GameTransfer[]
}

export async function getSystemConfig(key: string): Promise<string | null> {
  // Note: system_config table not yet migrated to Drizzle schema
  // Returning null until table is added to schema
  console.warn("System config table not yet available in Drizzle schema")
  return null
}

// Game Short Name Functions

/**
 * Validate game short name format
 * @param shortName - The short name to validate
 * @returns Object with valid flag and optional error message
 */
export function validateGameShortName(shortName: string): { valid: boolean; error?: string } {
  if (!shortName) {
    return { valid: false, error: 'Short name is required' }
  }

  if (shortName.length < 3) {
    return { valid: false, error: 'Short name must be at least 3 characters' }
  }

  if (shortName.length > 32) {
    return { valid: false, error: 'Short name must be at most 32 characters' }
  }

  if (!/^[a-z]+$/.test(shortName)) {
    return { valid: false, error: 'Short name must contain only lowercase letters (a-z)' }
  }

  // Reserved names that cannot be used
  const reservedNames = ['playkit', 'agentland', 'http', 'https', 'localhost', 'callback', 'oauth', 'auth', 'api']
  if (reservedNames.includes(shortName)) {
    return { valid: false, error: `"${shortName}" is a reserved name and cannot be used` }
  }

  return { valid: true }
}

/**
 * Check if a game short name is available (not used by another game)
 * @param shortName - The short name to check
 * @param excludeGameId - Optional game ID to exclude from check (for updates)
 * @returns Object with available flag and optional conflicting game info
 */
export async function checkGameShortNameAvailability(
  shortName: string,
  excludeGameId?: string
): Promise<{ available: boolean; conflictingGame?: { id: string; name: string } }> {
  let result
  if (excludeGameId) {
    result = await db
      .select({
        id: games.id,
        name: games.name,
      })
      .from(games)
      .where(
        and(
          eq(games.game_short_name, shortName),
          ne(games.id, excludeGameId),
          isNull(games.deleted_at)
        )
      )
      .limit(1)
  } else {
    result = await db
      .select({
        id: games.id,
        name: games.name,
      })
      .from(games)
      .where(
        and(
          eq(games.game_short_name, shortName),
          isNull(games.deleted_at)
        )
      )
      .limit(1)
  }

  if (result.length > 0) {
    return {
      available: false,
      conflictingGame: { id: result[0].id, name: result[0].name }
    }
  }

  return { available: true }
}

// Steam Integration Functions

/**
 * 更新游戏的Steam配置
 * @param gameId - 游戏ID
 * @param ownerId - 组织ID或用户ID（验证权限）
 * @param config - Steam配置
 */
export async function updateGameSteamConfig(
  gameId: string,
  ownerId: string,
  config: {
    steamAppId?: string | null
    steamWebApiKey?: string | null
  },
): Promise<Game> {
  // 验证owner是否拥有该游戏
  const game = await getGameById(gameId, ownerId)
  if (!game) {
    throw new Error("Game not found or access denied")
  }

  // 如果游戏被托管，不允许修改Steam配置
  if (game.is_hosted) {
    throw new Error("Game is currently hosted by the platform. Cannot update Steam configuration.")
  }

  // 如果提供了Steam Web API Key，进行加密
  let encryptedApiKey: string | null = null
  if (config.steamWebApiKey) {
    encryptedApiKey = await encryptApiKey(config.steamWebApiKey)
  }

  // 检查是否是Steam渠道，如果是则自动启用Steam认证
  const isSteamChannel = game.channel_type?.startsWith('steam_') ?? false
  const shouldEnableSteamAuth = isSteamChannel && !!(config.steamAppId || game.steam_app_id)

  const gameResult = await db
    .update(games)
    .set({
      steam_app_id: config.steamAppId || null,
      steam_web_api_key: encryptedApiKey,
      enable_steam_auth: shouldEnableSteamAuth,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(and(eq(games.id, gameId), eq(games.owner_id, ownerId)))
    .returning()

  const updatedGame = gameResult[0] as any as Game
  if (!updatedGame) {
    throw new Error("Failed to update Steam configuration")
  }

  return updatedGame
}

/**
 * 获取游戏的Steam配置（解密API Key）
 * @param gameId - 游戏ID
 */
export async function getGameSteamConfig(
  gameId: string,
): Promise<{
  enableSteamAuth: boolean
  steamAppId: string | null
  steamWebApiKey: string | null
} | null> {
  const game = await getGameById(gameId)
  if (!game) {
    return null
  }

  // Steam渠道自动启用Steam认证（即使enable_steam_auth未设置）
  const isSteamChannel = game.channel_type?.startsWith('steam_') ?? false
  const steamAuthEnabled = game.enable_steam_auth || isSteamChannel

  // 如果既不是Steam渠道也未启用Steam认证，返回null
  if (!steamAuthEnabled) {
    return null
  }

  // 解密Steam Web API Key
  let decryptedApiKey: string | null = null
  if (game.steam_web_api_key) {
    try {
      decryptedApiKey = await decryptApiKey(game.steam_web_api_key)
    } catch (error) {
      console.error("Failed to decrypt Steam Web API Key:", error)
      Sentry.captureException(error, {
        tags: { module: 'games', action: 'getGameSteamConfig' },
        extra: { gameId: game.id }
      })
      const message = error instanceof Error ? error.message : "Unknown error"
      throw new Error(`Failed to decrypt Steam Web API Key: ${message}`)
    }
  }

  return {
    enableSteamAuth: steamAuthEnabled,
    steamAppId: game.steam_app_id || null,
    steamWebApiKey: decryptedApiKey,
  }
}

// ============================================
// Multi-channel Distribution Functions
// ============================================

/**
 * Get games by owner ID (organization or user)
 * This is the new way to fetch games - by organization/workspace instead of user_id
 *
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx for personal workspace)
 */
export async function getGamesByOwner(ownerId: string): Promise<Game[]> {
  const result = await db
    .select({
      id: games.id,
      name: games.name,
      description: games.description,
      user_id: games.user_id,
      created_at: games.created_at,
      updated_at: games.updated_at,
      is_suspended: games.is_suspended,
      suspended_by: games.suspended_by,
      suspended_at: games.suspended_at,
      suspension_reason: games.suspension_reason,
      is_hosted: games.is_hosted,
      hosted_by: games.hosted_by,
      hosted_at: games.hosted_at,
      hosting_reason: games.hosting_reason,
      discount_rate: games.discount_rate,
      deleted_at: games.deleted_at,
      enable_steam_auth: games.enable_steam_auth,
      steam_app_id: games.steam_app_id,
      steam_web_api_key: games.steam_web_api_key,
      game_short_name: games.game_short_name,
      enable_input_moderation: games.enable_input_moderation,
      input_moderation_strategy: games.input_moderation_strategy,
      enable_output_moderation: games.enable_output_moderation,
      output_moderation_strategy: games.output_moderation_strategy,
      billing_to: games.billing_to,
      billing_mode: games.billing_mode,
      owner_id: games.owner_id,
      title_id: games.title_id,
      channel_type: games.channel_type,
      config_sync_source_id: games.config_sync_source_id,
      is_config_synced: games.is_config_synced,
      parent_channel: games.parent_channel,
      title_name: titles.name,
    })
    .from(games)
    .leftJoin(titles, eq(games.title_id, titles.id))
    .where(and(eq(games.owner_id, ownerId), isNull(games.deleted_at)))
    .orderBy(desc(games.created_at))

  return result as any as Game[]
}

/**
 * Create a new game with title and channel support
 * This creates both a Title and the first channel version (Game)
 *
 * @param name - Game name
 * @param ownerId - Organization ID or user ID
 * @param createdBy - User ID of creator
 * @param description - Optional description
 * @param channelType - Distribution channel (defaults to 'standalone')
 */
export async function createGameWithTitle(
  name: string,
  ownerId: string,
  createdBy: string,
  description?: string | null,
  channelType: DistributionChannel = 'standalone'
): Promise<{ title: Title; game: Game }> {
  // Import createTitle from titles module
  const { createTitle } = await import("./titles")

  // Create the title first
  const title = await createTitle(name, ownerId, createdBy, description)

  // Create the game (channel version)
  const gameResult = await db
    .insert(games)
    .values({
      name,
      user_id: createdBy,
      owner_id: ownerId,
      description: description || null,
      title_id: title.id,
      channel_type: channelType,
    })
    .returning()

  const game = gameResult[0] as any as Game

  // Grant the creator owner-level membership. `getTitlesWithAccessibleGames`
  // inner-joins `game_members` in the default 'my' view mode, so without this
  // row the creator cannot see the title/channel they just created — it would
  // be silently filtered out of the switcher and overview.
  const { addGameMember } = await import("./game-members")
  await addGameMember(game.id, createdBy, "owner", createdBy)

  return { title, game }
}

/**
 * Create a new channel version for an existing title
 *
 * @param titleId - Title ID
 * @param channelType - Distribution channel type
 * @param ownerId - Organization or user ID (for verification)
 * @param createdBy - User ID of creator
 * @param options - Additional options
 */
export async function createChannelVersion(
  titleId: string,
  channelType: DistributionChannel,
  ownerId: string,
  createdBy: string,
  options?: {
    syncFromGameId?: string  // Sync configuration from another channel
  }
): Promise<Game> {
  // Validate channel type
  if (!isValidChannel(channelType)) {
    throw new Error(`Invalid channel type: ${channelType}`)
  }

  // Get parent channel from channel-types definition
  const { getParentChannel } = await import("./channel-types")
  const parentChannel = getParentChannel(channelType)

  // Get title and verify ownership
  const { getTitleById, titleHasChannel } = await import("./titles")
  const title = await getTitleById(titleId)

  if (!title) {
    throw new Error("Title not found")
  }

  if (title.owner_id !== ownerId) {
    throw new Error("Access denied: not the owner of this title")
  }

  // Check if channel already exists
  if (await titleHasChannel(titleId, channelType)) {
    throw new Error(`Channel ${channelType} already exists for this title`)
  }

  // Prepare config sync settings
  let configFields: any = {}
  if (options?.syncFromGameId) {
    const sourceGame = await getGameById(options.syncFromGameId)
    if (sourceGame && sourceGame.title_id === titleId) {
      configFields = {
        billing_to: sourceGame.billing_to || 'player',
        enable_input_moderation: sourceGame.enable_input_moderation || false,
        input_moderation_strategy: sourceGame.input_moderation_strategy || 'error',
        enable_output_moderation: sourceGame.enable_output_moderation || false,
        output_moderation_strategy: sourceGame.output_moderation_strategy || 'error',
        config_sync_source_id: options.syncFromGameId,
        is_config_synced: true,
      }
    }
  }

  // Create the game (channel version)
  const gameResult = await db
    .insert(games)
    .values({
      name: title.name,
      user_id: createdBy,
      owner_id: ownerId,
      description: title.description || null,
      title_id: titleId,
      channel_type: channelType,
      parent_channel: parentChannel,
      billing_to: configFields.billing_to || title.default_billing_to || 'player',
      enable_input_moderation: configFields.enable_input_moderation || title.default_enable_input_moderation || false,
      input_moderation_strategy: configFields.input_moderation_strategy || title.default_input_moderation_strategy || 'error',
      enable_output_moderation: configFields.enable_output_moderation || title.default_enable_output_moderation || false,
      output_moderation_strategy: configFields.output_moderation_strategy || title.default_output_moderation_strategy || 'error',
      config_sync_source_id: configFields.config_sync_source_id || null,
      is_config_synced: configFields.is_config_synced || false,
    })
    .returning()

  const game = gameResult[0] as any as Game

  // Creator gets owner membership on the new channel so it's visible in the
  // default 'my' view mode (see createGameWithTitle for the rationale).
  const { addGameMember } = await import("./game-members")
  await addGameMember(game.id, createdBy, "owner", createdBy)

  return game
}

/**
 * Sync configuration from another channel version
 *
 * @param targetGameId - Game to update
 * @param sourceGameId - Game to sync from
 */
export async function syncGameConfig(
  targetGameId: string,
  sourceGameId: string
): Promise<Game> {
  // Get both games
  const targetGame = await getGameById(targetGameId)
  const sourceGame = await getGameById(sourceGameId)

  if (!targetGame || !sourceGame) {
    throw new Error("Game not found")
  }

  // Verify they belong to the same title
  if (targetGame.title_id !== sourceGame.title_id) {
    throw new Error("Games must belong to the same title to sync configuration")
  }

  // Sync configuration fields
  const gameResult = await db
    .update(games)
    .set({
      billing_to: sourceGame.billing_to || 'player',
      enable_input_moderation: sourceGame.enable_input_moderation || false,
      input_moderation_strategy: sourceGame.input_moderation_strategy || 'error',
      enable_output_moderation: sourceGame.enable_output_moderation || false,
      output_moderation_strategy: sourceGame.output_moderation_strategy || 'error',
      config_sync_source_id: sourceGameId,
      is_config_synced: true,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(games.id, targetGameId))
    .returning()

  return gameResult[0] as any as Game
}

/**
 * Disable config sync for a game
 *
 * @param gameId - Game ID
 */
export async function disableConfigSync(gameId: string): Promise<Game> {
  const gameResult = await db
    .update(games)
    .set({
      config_sync_source_id: null,
      is_config_synced: false,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(games.id, gameId))
    .returning()

  return gameResult[0] as any as Game
}

/**
 * Check if a user/organization is the owner of a game
 *
 * @param gameId - Game ID
 * @param ownerId - Organization ID or user ID
 */
export async function isGameOwner(gameId: string, ownerId: string): Promise<boolean> {
  const result = await db
    .select({ count: count() })
    .from(games)
    .where(
      and(
        eq(games.id, gameId),
        eq(games.owner_id, ownerId),
        isNull(games.deleted_at)
      )
    )

  return Number(result[0]?.count || 0) > 0
}

/**
 * Get a game with its title information
 *
 * @param gameId - Game ID
 */
export async function getGameWithTitle(gameId: string): Promise<Game | null> {
  const result = await db
    .select({
      id: games.id,
      name: games.name,
      description: games.description,
      user_id: games.user_id,
      created_at: games.created_at,
      updated_at: games.updated_at,
      is_suspended: games.is_suspended,
      suspended_by: games.suspended_by,
      suspended_at: games.suspended_at,
      suspension_reason: games.suspension_reason,
      is_hosted: games.is_hosted,
      hosted_by: games.hosted_by,
      hosted_at: games.hosted_at,
      hosting_reason: games.hosting_reason,
      discount_rate: games.discount_rate,
      deleted_at: games.deleted_at,
      enable_steam_auth: games.enable_steam_auth,
      steam_app_id: games.steam_app_id,
      steam_web_api_key: games.steam_web_api_key,
      game_short_name: games.game_short_name,
      enable_input_moderation: games.enable_input_moderation,
      input_moderation_strategy: games.input_moderation_strategy,
      enable_output_moderation: games.enable_output_moderation,
      output_moderation_strategy: games.output_moderation_strategy,
      billing_to: games.billing_to,
      billing_mode: games.billing_mode,
      owner_id: games.owner_id,
      title_id: titles.id,
      channel_type: games.channel_type,
      config_sync_source_id: games.config_sync_source_id,
      is_config_synced: games.is_config_synced,
      parent_channel: games.parent_channel,
      title_name: titles.name,
      title_owner_id: titles.owner_id,
    })
    .from(games)
    .leftJoin(titles, eq(games.title_id, titles.id))
    .where(and(eq(games.id, gameId), isNull(games.deleted_at)))
    .limit(1)

  return (result[0] as any) || null
}

/**
 * Get all games (channels) under a title that have a specific parent_channel
 *
 * @param titleId - Title ID
 * @param parentChannel - Parent channel type (e.g., 'steam_release')
 */
export async function getChildChannels(
  titleId: string,
  parentChannel: DistributionChannel
): Promise<Game[]> {
  return await db
    .select()
    .from(games)
    .where(
      and(
        eq(games.title_id, titleId),
        eq(games.parent_channel, parentChannel),
        isNull(games.deleted_at)
      )
    )
    .orderBy(asc(games.channel_type)) as any as Game[]
}

/**
 * Get games by parent channel type across all titles for a specific owner
 *
 * @param ownerId - Owner ID
 * @param parentChannel - Parent channel type
 */
export async function getGamesByParentChannel(
  ownerId: string,
  parentChannel: DistributionChannel
): Promise<Game[]> {
  return await db
    .select()
    .from(games)
    .where(
      and(
        eq(games.owner_id, ownerId),
        eq(games.parent_channel, parentChannel),
        isNull(games.deleted_at)
      )
    )
    .orderBy(asc(games.name), asc(games.channel_type)) as any as Game[]
}
