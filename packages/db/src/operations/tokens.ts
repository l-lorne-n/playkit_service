// Token管理相关功能
import { eq, and, or, asc, desc, sql as drizzleSql, isNull, isNotNull } from "drizzle-orm"
import { db } from "../drizzle"
import { tokens, games } from "../schema/schema"
import { Token } from "../types"
import { getGameById } from "./games"
import { TOKEN_CONFIG } from "./token-config"
import { SCOPES } from "../auth/scope"
import { toNumericString, NUMERIC_PRECISION } from "../schema/custom-types"
import { withDbRetry } from "./utils"

/**
 * Default scope set when callers don't specify. Matches the legacy single
 * value behaviour (writing `'developer:full'` as the sole array entry);
 * `@playkit/auth/scopes#resolveScopes` expands the bundle at enforcement
 * time so the SDK contract stays identical.
 */
const DEFAULT_DEVELOPER_SCOPES: readonly string[] = [SCOPES.DEVELOPER_FULL]
const DEFAULT_PLAYER_SCOPES: readonly string[] = [SCOPES.PLAYER_PLAY]

/** Developer Token 默认可用余额 (USD) */
const DEFAULT_DEVELOPER_TOKEN_BALANCE_USD = '10.00000000'

/** Player Token 默认可用余额 (USD) */
const DEFAULT_PLAYER_TOKEN_BALANCE_USD = '5.00000000'

/** Maximum allowed balance for tokens (NUMERIC 16,8 allows up to 99,999,999.99999999) */
const MAX_TOKEN_BALANCE_USD = 99_999_999

/**
 * Canonical wallet owner for a token.
 *
 * New multi-tenant developer tokens carry `owner_id` (org_xxx or user_xxx).
 * Older rows only have `user_uuid`, so callers must fallback to preserve
 * compatibility instead of charging or reading the wrong wallet.
 */
export function getTokenOwnerId(
  token: Pick<Token, "owner_id" | "user_uuid">,
): string {
  return token.owner_id || token.user_uuid
}

async function developerTokenBelongsToOwner(
  token: Pick<Token, "owner_id" | "user_uuid" | "game_id" | "token_type">,
  ownerId: string,
): Promise<boolean> {
  if (token.token_type !== 'developer') return false
  if (token.owner_id === ownerId) return true
  if (token.owner_id) return false

  if (!token.game_id) {
    return token.user_uuid === ownerId
  }

  const game = await getGameById(token.game_id)
  return game?.owner_id === ownerId
}

/**
 * Validate and format token balance to prevent numeric overflow
 * @param balance - The balance value to validate
 * @returns Formatted balance string safe for database storage
 * @throws Error if balance exceeds maximum allowed value
 */
function validateAndFormatBalance(balance: number): string {
  if (balance < 0) {
    throw new Error(`Invalid token balance: ${balance}. Balance cannot be negative.`)
  }
  if (balance > MAX_TOKEN_BALANCE_USD) {
    throw new Error(`Invalid token balance: ${balance}. Maximum allowed balance is $${MAX_TOKEN_BALANCE_USD.toLocaleString()}.`)
  }
  return toNumericString(balance, NUMERIC_PRECISION.CURRENCY)
}

// Helper function to generate UUID using Web Crypto API
function generateUUID(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  // Fallback for environments without crypto.randomUUID
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === "x" ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

/**
 * 创建 Developer Token (Dashboard 创建，永不过期)
 * @param gameId - Game ID, or null for account-level tokens
 * @param userId - User who creates this token (creator)
 * @param tokenName - Token name
 * @param scope - Token scope
 * @param ownerId - Optional owner ID (org_xxx or user_xxx). Required when gameId is null.
 * @param initialBalanceUsd - Optional: custom initial balance in USD (default: $10)
 */
export async function createDeveloperToken(
  gameId: string | null,
  userId: string,
  tokenName: string,
  scopes: readonly string[] = DEFAULT_DEVELOPER_SCOPES,
  ownerId?: string,
  initialBalanceUsd?: number
): Promise<Token> {
  let tokenOwnerId: string

  if (gameId) {
    // Game-bound token: check hosted status and derive owner from game
    const game = await getGameById(gameId)
    if (game?.is_hosted) {
      throw new Error("Game is currently hosted by the platform. Cannot create developer tokens.")
    }
    tokenOwnerId = ownerId || game?.owner_id || userId
  } else {
    // Account-level token: ownerId must be provided or fallback to userId
    tokenOwnerId = ownerId || userId
  }

  // 生成以dev-开头的Token ID
  const tokenId = `dev-${generateUUID()}`

  // Validate and format initial balance if provided, otherwise use default
  const balanceUsd = initialBalanceUsd !== undefined
    ? validateAndFormatBalance(initialBalanceUsd)
    : DEFAULT_DEVELOPER_TOKEN_BALANCE_USD

  const tokenResult = await db
    .insert(tokens)
    .values({
      id: tokenId,
      game_id: gameId,
      user_uuid: userId,
      owner_id: tokenOwnerId,
      created_by: userId,
      token_type: 'developer',
      name: tokenName,
      scopes: [...scopes],
      expires_at: null,
      available_balance_usd: balanceUsd,
    })
    .returning()

  console.log(`[DATABASE] Created developer token ${tokenId} with balance $${balanceUsd}`)
  return tokenResult[0] as Token
}

/**
 * 创建 Developer Token (Device Auth 创建，有过期时间)
 * 用于 Unity 编辑器等场景，需要配合 refresh_token 使用
 * @param gameId - Game ID
 * @param userId - User who creates this token (creator)
 * @param channel - Token channel
 * @param scope - Token scope
 * @param ownerId - Optional owner ID (org_xxx or user_xxx). If not provided, uses game's owner_id.
 * @param initialBalanceUsd - Optional: custom initial balance (default: $10)
 * @param clientId - Optional: 来源客户端标识
 */
export async function createDeveloperTokenWithExpiry(
  gameId: string,
  userId: string,
  channel: string = 'device_auth',
  scopes: readonly string[] = DEFAULT_DEVELOPER_SCOPES,
  ownerId?: string,
  initialBalanceUsd?: number,
  clientId?: string
): Promise<Token> {
  // Check if game is hosted
  const game = await getGameById(gameId)
  if (game?.is_hosted) {
    throw new Error("Game is currently hosted by the platform. Cannot create developer tokens.")
  }

  // Use game's owner_id if not provided, fallback to userId
  const tokenOwnerId = ownerId || game?.owner_id || userId

  // 生成以dev-开头的Token ID
  const tokenId = `dev-${generateUUID()}`

  // 设置7天有效期
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + TOKEN_CONFIG.ACCESS_TOKEN_EXPIRES_DAYS)

  // Validate and format initial balance if provided, otherwise use default
  const balanceUsd = initialBalanceUsd !== undefined
    ? validateAndFormatBalance(initialBalanceUsd)
    : DEFAULT_DEVELOPER_TOKEN_BALANCE_USD

  const tokenResult = await db
    .insert(tokens)
    .values({
      id: tokenId,
      game_id: gameId,
      user_uuid: userId,
      owner_id: tokenOwnerId,
      created_by: userId,
      token_type: 'developer',
      channel: channel,
      scopes: [...scopes],
      expires_at: expiresAt.toISOString(),
      available_balance_usd: balanceUsd,
      client_id: clientId || null,
    })
    .returning()

  console.log(`[DATABASE] Created developer token with expiry ${tokenId} with balance $${balanceUsd}`)
  return tokenResult[0] as Token
}

/**
 * 创建 Global Developer Token (无 game_id，访问开发者所有游戏)
 * 用于 Unity 编辑器的全局开发者认证
 * @param userId - User who creates this token (creator)
 * @param channel - Token channel
 * @param scope - Token scope
 * @param ownerId - Optional owner ID (org_xxx or user_xxx). If not provided, uses userId.
 * @param initialBalanceUsd - Optional: custom initial balance (default: $10)
 */
export async function createGlobalDeveloperToken(
  userId: string,
  channel: string = 'device_auth',
  scopes: readonly string[] = DEFAULT_DEVELOPER_SCOPES,
  ownerId?: string,
  initialBalanceUsd?: number
): Promise<Token> {
  // Use provided ownerId or fallback to userId
  const tokenOwnerId = ownerId || userId

  console.log("[DATABASE] Creating global developer token for user:", userId, "owner:", tokenOwnerId, "channel:", channel, "scopes:", scopes)

  // Revoke existing global developer tokens for this owner in the same channel
  const existingTokens = await db
    .select()
    .from(tokens)
    .where(
      and(
        eq(tokens.owner_id, tokenOwnerId),
        eq(tokens.token_type, 'developer'),
        isNull(tokens.game_id),
        eq(tokens.is_active, true),
        eq(tokens.channel, channel)
      )
    )

  if (existingTokens.length > 0) {
    console.log("[DATABASE] Revoking existing global developer tokens:", existingTokens.map(t => t.id))
    await db
      .update(tokens)
      .set({ is_active: false })
      .where(
        and(
          eq(tokens.owner_id, tokenOwnerId),
          eq(tokens.token_type, 'developer'),
          isNull(tokens.game_id),
          eq(tokens.is_active, true),
          eq(tokens.channel, channel)
        )
      )
  }

  // 生成以dev-开头的Token ID
  const tokenId = `dev-${generateUUID()}`

  // 设置7天有效期
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + TOKEN_CONFIG.ACCESS_TOKEN_EXPIRES_DAYS)

  // Validate and format initial balance if provided, otherwise use default
  const balanceUsd = initialBalanceUsd !== undefined
    ? validateAndFormatBalance(initialBalanceUsd)
    : DEFAULT_DEVELOPER_TOKEN_BALANCE_USD

  const tokenResult = await db
    .insert(tokens)
    .values({
      id: tokenId,
      game_id: null,
      user_uuid: userId,
      owner_id: tokenOwnerId,
      created_by: userId,
      token_type: 'developer',
      channel: channel,
      name: 'Global Developer Token',
      scopes: [...scopes],
      expires_at: expiresAt.toISOString(),
      available_balance_usd: balanceUsd,
    })
    .returning()

  console.log(`[DATABASE] Created global developer token ${tokenId} with balance $${balanceUsd}`)
  return tokenResult[0] as Token
}

export async function createPlayerToken(
  gameId: string,
  userUuid: string,
  channel: string = 'game_headless',
  scopes: readonly string[] = DEFAULT_PLAYER_SCOPES,
  clientId?: string,
  initialBalanceUsd?: number
): Promise<Token> {
  console.log("[DATABASE] Creating player token for game:", gameId, "user:", userUuid)

  // 生成以player-开头的Token ID
  const tokenId = `player-${generateUUID()}`

  // 设置7天有效期（与全局 token 保持一致）
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + TOKEN_CONFIG.ACCESS_TOKEN_EXPIRES_DAYS)

  // Validate and format initial balance if provided, otherwise use default
  const balanceUsd = initialBalanceUsd !== undefined
    ? validateAndFormatBalance(initialBalanceUsd)
    : DEFAULT_PLAYER_TOKEN_BALANCE_USD

  // Player tokens always belong to the player (userUuid), not the organization
  const tokenResult = await db
    .insert(tokens)
    .values({
      id: tokenId,
      game_id: gameId,
      user_uuid: userUuid,
      owner_id: userUuid,
      created_by: userUuid,
      token_type: 'player',
      channel: channel,
      scopes: [...scopes],
      expires_at: expiresAt.toISOString(),
      client_id: clientId || null,
      available_balance_usd: balanceUsd,
    })
    .returning()

  console.log(`[DATABASE] Created player token ${tokenId} with balance $${balanceUsd}`)
  return tokenResult[0] as Token
}

// TODO [Recommendation 3]: 强制游戏绑定
// 计划废弃此函数，所有新 token 应使用 createPlayerToken 并绑定 game_id
// 步骤:
// 1. 在所有调用处添加 game_id 参数
// 2. 将此函数标记为 @deprecated
// 3. 2025 Q2 后删除此函数
export async function createGlobalPlayerToken(
  userUuid: string,
  channel: string = 'external',
  name?: string,
  scopes: readonly string[] = DEFAULT_PLAYER_SCOPES,
  initialBalanceUsd?: number
): Promise<Token> {
  console.log("[DATABASE] Creating global player token for user:", userUuid, "channel:", channel, "scopes:", scopes)

  // Import channel utility dynamically to avoid circular dependency
  const { isExclusiveChannel, logDeprecatedChannelUsage } = await import('./token-channels')

  // Log deprecation warning for deprecated channels
  logDeprecatedChannelUsage(channel, `createGlobalPlayerToken for user ${userUuid}`)

  // 只吊销同一channel内的现有tokens (by owner_id for new tokens, user_uuid for backward compatibility)
  const existingTokens = await db
    .select()
    .from(tokens)
    .where(
      and(
        eq(tokens.user_uuid, userUuid),
        eq(tokens.token_type, 'player'),
        isNull(tokens.game_id),
        eq(tokens.is_active, true),
        or(
          eq(tokens.channel, channel),
          and(
            isNull(tokens.channel),
            drizzleSql`${channel} = 'external'`
          )
        )
      )
    )

  if (existingTokens.length > 0) {
    console.log("[DATABASE] Revoking existing same channel tokens:", existingTokens.map(t => `${t.id}(${t.channel || 'null'})`))
    await db
      .update(tokens)
      .set({ is_active: false })
      .where(
        and(
          eq(tokens.user_uuid, userUuid),
          eq(tokens.token_type, 'player'),
          isNull(tokens.game_id),
          eq(tokens.is_active, true),
          or(
            eq(tokens.channel, channel),
            and(
              isNull(tokens.channel),
              drizzleSql`${channel} = 'external'`
            )
          )
        )
      )
  }

  // 设置7天有效期
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + TOKEN_CONFIG.ACCESS_TOKEN_EXPIRES_DAYS)

  // 生成以player-开头的Token ID
  const tokenId = `player-${generateUUID()}`

  // Validate and format initial balance if provided, otherwise use default
  const balanceUsd = initialBalanceUsd !== undefined
    ? validateAndFormatBalance(initialBalanceUsd)
    : DEFAULT_PLAYER_TOKEN_BALANCE_USD

  // Player tokens always belong to the player, not the organization
  const tokenResult = await db
    .insert(tokens)
    .values({
      id: tokenId,
      game_id: null,
      user_uuid: userUuid,
      owner_id: userUuid,
      created_by: userUuid,
      token_type: 'player',
      channel: channel,
      name: name || `Global Player Token (${channel})`,
      scopes: [...scopes],
      expires_at: expiresAt.toISOString(),
      available_balance_usd: balanceUsd,
    })
    .returning()

  console.log(`[DATABASE] Created new global player token ${tokenId} with balance $${balanceUsd}`)
  return tokenResult[0] as Token
}

export async function getTokenById(tokenId: string): Promise<Token | null> {
  // Hot path: every API request validates a token. Retry transient pg pool/network
  // errors (Neon idle drop, ECONNRESET) so a single hiccup doesn't 502 the request.
  const tokenResult = await withDbRetry(() =>
    db
      .select()
      .from(tokens)
      .where(
        and(
          eq(tokens.id, tokenId),
          eq(tokens.is_active, true),
          or(
            isNull(tokens.expires_at),
            drizzleSql`${tokens.expires_at} > NOW()`
          )
        )
      )
      .limit(1)
  )

  return (tokenResult[0] as Token) || null
}

export async function updateTokenLastUsed(tokenId: string): Promise<void> {
  await db
    .update(tokens)
    .set({ last_used_at: drizzleSql`NOW()` })
    .where(eq(tokens.id, tokenId))
}

export async function getUserDeveloperTokens(gameId: string, userId: string): Promise<Token[]> {
  return await db
    .select()
    .from(tokens)
    .where(
      and(
        eq(tokens.game_id, gameId),
        eq(tokens.user_uuid, userId),
        eq(tokens.token_type, 'developer'),
        eq(tokens.is_active, true)
      )
    )
    .orderBy(desc(tokens.created_at)) as Token[]
}

// Alias for getUserDeveloperTokens
export async function getDeveloperTokensByGameAndUser(gameId: string, userId: string): Promise<Token[]> {
  return getUserDeveloperTokens(gameId, userId)
}

export async function getGameTokens(gameId: string): Promise<Token[]> {
  return await db
    .select()
    .from(tokens)
    .where(eq(tokens.game_id, gameId))
    .orderBy(desc(tokens.created_at)) as Token[]
}

/** Name of the auto-provisioned developer token every game gets. */
export const DEFAULT_DEV_KEY_NAME = "Default Dev Key"

/**
 * Return the game's developer key, minting one named "Default Dev Key" if the
 * game has none. Used at game creation (every new game ships with a usable key)
 * and as a backfill for games created before auto-provisioning existed (e.g.
 * the docs vibe-coding flow): an existing active developer token is reused, so
 * the key stays stable and shared across the game's collaborators rather than
 * multiplying per visitor.
 *
 * `ownerId` (the game's authoritative owner — org_xxx or user_xxx) is used as
 * the token owner so billing lands on the right workspace; falls back to the
 * game's own owner_id when omitted.
 */
export async function ensureDefaultDeveloperToken(
  gameId: string,
  userId: string,
  ownerId?: string,
): Promise<Token> {
  const existing = await db
    .select()
    .from(tokens)
    .where(
      and(
        eq(tokens.game_id, gameId),
        eq(tokens.token_type, 'developer'),
        eq(tokens.is_active, true),
      ),
    )
    .orderBy(asc(tokens.created_at))
    .limit(1) as Token[]

  if (existing.length > 0) return existing[0]

  return createDeveloperToken(gameId, userId, DEFAULT_DEV_KEY_NAME, undefined, ownerId)
}

export async function updateTokenName(tokenId: string, newName: string, userId: string): Promise<Token> {
  // Check if game is hosted
  const token = await getTokenById(tokenId)
  if (!token) throw new Error("Token not found")
  if (token.game_id) {
    const game = await getGameById(token.game_id)
    if (game?.is_hosted) {
      throw new Error("Game is currently hosted by the platform. Cannot rename developer tokens.")
    }
  }

  const tokenResult = await db
    .update(tokens)
    .set({ name: newName })
    .where(
      and(
        eq(tokens.id, tokenId),
        eq(tokens.user_uuid, userId),
        eq(tokens.token_type, 'developer')
      )
    )
    .returning()

  const updatedToken = tokenResult[0]
  if (!updatedToken) {
    throw new Error("Token not found or access denied")
  }
  return updatedToken as Token
}

export async function deleteToken(tokenId: string, userId: string): Promise<void> {
  // Check if game is hosted
  const token = await getTokenById(tokenId)
  if (!token) throw new Error("Token not found")
  if (token.game_id) {
    const game = await getGameById(token.game_id)
    if (game?.is_hosted) {
      throw new Error("Game is currently hosted by the platform. Cannot delete developer tokens.")
    }
  }

  const result = await db
    .update(tokens)
    .set({ is_active: false })
    .where(
      and(
        eq(tokens.id, tokenId),
        eq(tokens.user_uuid, userId),
        eq(tokens.token_type, 'developer')
      )
    )
    .returning({ id: tokens.id })

  if (result.length === 0) {
    throw new Error("Token not found or access denied")
  }
}

export async function regenerateToken(tokenId: string, userId: string): Promise<Token> {
  // 获取原Token信息
  const oldTokenResult = await db
    .select()
    .from(tokens)
    .where(
      and(
        eq(tokens.id, tokenId),
        eq(tokens.user_uuid, userId),
        eq(tokens.token_type, 'developer')
      )
    )
    .limit(1)

  const oldToken = oldTokenResult[0]

  if (!oldToken) {
    throw new Error("Token not found or access denied")
  }

  // Check if game is hosted
  if (oldToken.game_id) {
    const game = await getGameById(oldToken.game_id)
    if (game?.is_hosted) {
      throw new Error("Game is currently hosted by the platform. Cannot regenerate developer tokens.")
    }
  }

  // 禁用旧Token
  await db
    .update(tokens)
    .set({ is_active: false })
    .where(eq(tokens.id, tokenId))

  // 创建新Token，保留原 scopes，重置余额为默认值
  const newTokenId = `dev-${generateUUID()}`
  const carriedScopes = oldToken.scopes && oldToken.scopes.length > 0
    ? oldToken.scopes
    : [...DEFAULT_DEVELOPER_SCOPES]
  const newTokenResult = await db
    .insert(tokens)
    .values({
      id: newTokenId,
      game_id: oldToken.game_id,
      user_uuid: oldToken.user_uuid,
      owner_id: oldToken.owner_id,
      created_by: oldToken.created_by ?? oldToken.user_uuid,
      token_type: 'developer',
      name: oldToken.name,
      channel: oldToken.channel,
      scopes: carriedScopes,
      expires_at: null,
      available_balance_usd: DEFAULT_DEVELOPER_TOKEN_BALANCE_USD,
      client_id: oldToken.client_id,
    })
    .returning()

  console.log(`[DATABASE] Regenerated developer token ${newTokenId} with default balance $${DEFAULT_DEVELOPER_TOKEN_BALANCE_USD}`)
  return newTokenResult[0] as Token
}

export async function updateTokenNameByOwner(
  tokenId: string,
  newName: string,
  ownerId: string,
): Promise<Token> {
  const token = await getTokenById(tokenId)
  if (!token) throw new Error("Token not found")
  if (!(await developerTokenBelongsToOwner(token, ownerId))) {
    throw new Error("Token not found or access denied")
  }
  if (token.game_id) {
    const game = await getGameById(token.game_id)
    if (game?.is_hosted) {
      throw new Error("Game is currently hosted by the platform. Cannot rename developer tokens.")
    }
  }

  const tokenResult = await db
    .update(tokens)
    .set({ name: newName })
    .where(
      and(
        eq(tokens.id, tokenId),
        eq(tokens.token_type, 'developer')
      )
    )
    .returning()

  const updatedToken = tokenResult[0]
  if (!updatedToken) {
    throw new Error("Token not found or access denied")
  }
  return updatedToken as Token
}

export async function deleteTokenByOwner(
  tokenId: string,
  ownerId: string,
): Promise<void> {
  const token = await getTokenById(tokenId)
  if (!token) throw new Error("Token not found")
  if (!(await developerTokenBelongsToOwner(token, ownerId))) {
    throw new Error("Token not found or access denied")
  }
  if (token.game_id) {
    const game = await getGameById(token.game_id)
    if (game?.is_hosted) {
      throw new Error("Game is currently hosted by the platform. Cannot delete developer tokens.")
    }
  }

  const result = await db
    .update(tokens)
    .set({ is_active: false })
    .where(
      and(
        eq(tokens.id, tokenId),
        eq(tokens.token_type, 'developer')
      )
    )
    .returning({ id: tokens.id })

  if (result.length === 0) {
    throw new Error("Token not found or access denied")
  }
}

export async function regenerateTokenByOwner(
  tokenId: string,
  ownerId: string,
): Promise<Token> {
  const oldToken = await getTokenById(tokenId)
  if (!oldToken) {
    throw new Error("Token not found or access denied")
  }
  if (!(await developerTokenBelongsToOwner(oldToken, ownerId))) {
    throw new Error("Token not found or access denied")
  }

  if (oldToken.game_id) {
    const game = await getGameById(oldToken.game_id)
    if (game?.is_hosted) {
      throw new Error("Game is currently hosted by the platform. Cannot regenerate developer tokens.")
    }
  }

  await db
    .update(tokens)
    .set({ is_active: false })
    .where(eq(tokens.id, tokenId))

  const newTokenId = `dev-${generateUUID()}`
  const carriedScopes = oldToken.scopes && oldToken.scopes.length > 0
    ? oldToken.scopes
    : [...DEFAULT_DEVELOPER_SCOPES]
  const newTokenResult = await db
    .insert(tokens)
    .values({
      id: newTokenId,
      game_id: oldToken.game_id,
      user_uuid: oldToken.user_uuid,
      owner_id: oldToken.owner_id ?? ownerId,
      created_by: oldToken.created_by ?? oldToken.user_uuid,
      token_type: 'developer',
      name: oldToken.name,
      channel: oldToken.channel,
      scopes: carriedScopes,
      expires_at: null,
      available_balance_usd: DEFAULT_DEVELOPER_TOKEN_BALANCE_USD,
      client_id: oldToken.client_id,
    })
    .returning()

  console.log(`[DATABASE] Regenerated developer token ${newTokenId} for owner ${ownerId} with default balance $${DEFAULT_DEVELOPER_TOKEN_BALANCE_USD}`)
  return newTokenResult[0] as Token
}

// New function to revoke all developer tokens for a game
export async function revokeDeveloperTokens(gameId: string, adminUserId: string): Promise<number> {
  console.log(`[DATABASE] Revoking all developer tokens for game: ${gameId} by admin: ${adminUserId}`)

  // Get all active developer tokens for the game before revoking
  const activeTokens = await db
    .select()
    .from(tokens)
    .where(
      and(
        eq(tokens.game_id, gameId),
        eq(tokens.token_type, 'developer'),
        eq(tokens.is_active, true)
      )
    )

  if (activeTokens.length === 0) {
    console.log(`[DATABASE] No active developer tokens found for game: ${gameId}`)
    return 0
  }

  // Revoke all active developer tokens
  const result = await db
    .update(tokens)
    .set({ is_active: false })
    .where(
      and(
        eq(tokens.game_id, gameId),
        eq(tokens.token_type, 'developer'),
        eq(tokens.is_active, true)
      )
    )
    .returning({ id: tokens.id })

  const revokedCount = result.length

  // Record admin action for token revocation

  console.log(`[DATABASE] Revoked ${revokedCount} developer tokens for game: ${gameId}`)
  return revokedCount
}

// Get active token by user and channel (for OAuth flow)
export async function getActiveTokenByUserAndChannel(
  userUuid: string,
  channel: string
): Promise<Token | null> {
  const result = await db
    .select()
    .from(tokens)
    .where(
      and(
        eq(tokens.user_uuid, userUuid),
        eq(tokens.channel, channel),
        eq(tokens.token_type, 'player'),
        isNull(tokens.game_id),
        eq(tokens.is_active, true),
        or(
          isNull(tokens.expires_at),
          drizzleSql`${tokens.expires_at} > NOW()`
        )
      )
    )
    .limit(1)

  return (result[0] as Token) || null
}

/**
 * Revoke all tokens created by a specific user within an organization
 * Called when a member leaves the organization
 * @param ownerId - Organization ID (org_xxx)
 * @param createdBy - User ID of the member who left
 * @returns Number of tokens revoked
 */
export async function revokeTokensByCreator(
  ownerId: string,
  createdBy: string
): Promise<number> {
  console.log(`[DATABASE] Revoking tokens for creator ${createdBy} in org ${ownerId}`)

  const result = await db
    .update(tokens)
    .set({ is_active: false })
    .where(
      and(
        eq(tokens.owner_id, ownerId),
        eq(tokens.created_by, createdBy),
        eq(tokens.is_active, true)
      )
    )
    .returning({ id: tokens.id })

  const revokedCount = result.length
  console.log(`[DATABASE] Revoked ${revokedCount} tokens for creator ${createdBy} in org ${ownerId}`)
  return revokedCount
}

/**
 * Get all tokens by owner (for organization token management)
 * @param ownerId - Owner ID (org_xxx or user_xxx)
 * @returns List of active tokens
 */
export async function getTokensByOwner(ownerId: string): Promise<Token[]> {
  return await db
    .select()
    .from(tokens)
    .where(
      and(
        eq(tokens.owner_id, ownerId),
        eq(tokens.is_active, true)
      )
    )
    .orderBy(desc(tokens.created_at)) as Token[]
}

/**
 * Get developer tokens by owner (for organization developer token management)
 * @param ownerId - Owner ID (org_xxx or user_xxx)
 * @returns List of active developer tokens
 */
export async function getDeveloperTokensByOwner(ownerId: string): Promise<Token[]> {
  return await db
    .select()
    .from(tokens)
    .where(
      and(
        eq(tokens.owner_id, ownerId),
        eq(tokens.token_type, 'developer'),
        eq(tokens.is_active, true)
      )
    )
    .orderBy(desc(tokens.created_at)) as Token[]
}
