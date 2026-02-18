// Refresh Token 管理
// 用于 OAuth token 刷新功能

import { eq, and, or, desc, sql, isNull, lt, gt } from "drizzle-orm"
import { db } from "../drizzle"
import { refresh_tokens, tokens } from "../schema/schema"
import { RefreshToken, Token } from "../types"
import { TOKEN_CONFIG, getRefreshTokenExpiresSec } from "./token-config"

/**
 * 创建 Refresh Token
 * @param accessTokenId - 关联的 Access Token ID
 * @param userUuid - 用户 UUID
 * @param gameId - 游戏 ID（null 表示全局 token）
 * @param channel - Token channel
 */
export async function createRefreshToken(
  accessTokenId: string,
  userUuid: string,
  gameId: string | null,
  channel: string
): Promise<RefreshToken> {
  const id = `rt-${crypto.randomUUID()}`
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + TOKEN_CONFIG.REFRESH_TOKEN_EXPIRES_DAYS)

  console.log(`[REFRESH-TOKEN] Creating refresh token for user: ${userUuid}, access token: ${accessTokenId}`)

  const result = await db
    .insert(refresh_tokens)
    .values({
      id,
      user_uuid: userUuid,
      game_id: gameId,
      channel,
      access_token_id: accessTokenId,
      expires_at: expiresAt.toISOString(),
    })
    .returning()

  console.log(`[REFRESH-TOKEN] Created refresh token: ${id}`)
  return result[0] as RefreshToken
}

/**
 * 获取 Refresh Token
 * @param refreshTokenId - Refresh Token ID
 */
export async function getRefreshToken(refreshTokenId: string): Promise<RefreshToken | null> {
  const result = await db
    .select()
    .from(refresh_tokens)
    .where(
      and(
        eq(refresh_tokens.id, refreshTokenId),
        eq(refresh_tokens.is_revoked, false),
        gt(refresh_tokens.expires_at, sql`NOW()`)
      )
    )
    .limit(1)

  return (result[0] as RefreshToken) || null
}

/**
 * 通过 Access Token ID 获取 Refresh Token
 * @param accessTokenId - Access Token ID
 */
export async function getRefreshTokenByAccessToken(accessTokenId: string): Promise<RefreshToken | null> {
  const result = await db
    .select()
    .from(refresh_tokens)
    .where(
      and(
        eq(refresh_tokens.access_token_id, accessTokenId),
        eq(refresh_tokens.is_revoked, false),
        gt(refresh_tokens.expires_at, sql`NOW()`)
      )
    )
    .limit(1)

  return (result[0] as RefreshToken) || null
}

/**
 * 吊销 Refresh Token
 * @param refreshTokenId - Refresh Token ID
 */
export async function revokeRefreshToken(refreshTokenId: string): Promise<void> {
  console.log(`[REFRESH-TOKEN] Revoking refresh token: ${refreshTokenId}`)

  await db
    .update(refresh_tokens)
    .set({ is_revoked: true })
    .where(eq(refresh_tokens.id, refreshTokenId))
}

/**
 * 吊销用户在指定游戏的所有 Refresh Token
 * @param userUuid - 用户 UUID
 * @param gameId - 游戏 ID（null 表示全局）
 */
export async function revokeUserRefreshTokens(userUuid: string, gameId: string | null): Promise<number> {
  console.log(`[REFRESH-TOKEN] Revoking all refresh tokens for user: ${userUuid}, game: ${gameId || 'global'}`)

  let result
  if (gameId) {
    result = await db
      .update(refresh_tokens)
      .set({ is_revoked: true })
      .where(
        and(
          eq(refresh_tokens.user_uuid, userUuid),
          eq(refresh_tokens.game_id, gameId),
          eq(refresh_tokens.is_revoked, false)
        )
      )
      .returning({ id: refresh_tokens.id })
  } else {
    result = await db
      .update(refresh_tokens)
      .set({ is_revoked: true })
      .where(
        and(
          eq(refresh_tokens.user_uuid, userUuid),
          isNull(refresh_tokens.game_id),
          eq(refresh_tokens.is_revoked, false)
        )
      )
      .returning({ id: refresh_tokens.id })
  }

  console.log(`[REFRESH-TOKEN] Revoked ${result.length} refresh tokens`)
  return result.length
}

/**
 * 更新 Refresh Token 关联的 Access Token
 * @param refreshTokenId - Refresh Token ID
 * @param newAccessTokenId - 新的 Access Token ID
 */
export async function updateRefreshTokenAccessToken(
  refreshTokenId: string,
  newAccessTokenId: string
): Promise<void> {
  console.log(`[REFRESH-TOKEN] Updating refresh token ${refreshTokenId} to new access token: ${newAccessTokenId}`)

  await db
    .update(refresh_tokens)
    .set({
      access_token_id: newAccessTokenId,
      last_used_at: sql`NOW()`,
    })
    .where(eq(refresh_tokens.id, refreshTokenId))
}

/**
 * 清理过期的 Refresh Token
 */
export async function cleanupExpiredRefreshTokens(): Promise<number> {
  const result = await db
    .delete(refresh_tokens)
    .where(
      or(
        lt(refresh_tokens.expires_at, sql`NOW()`),
        eq(refresh_tokens.is_revoked, true)
      )
    )
    .returning({ id: refresh_tokens.id })

  console.log(`[REFRESH-TOKEN] Cleaned up ${result.length} expired/revoked refresh tokens`)
  return result.length
}

/**
 * 获取用户的活跃 Refresh Token 数量
 * @param userUuid - 用户 UUID
 */
export async function getUserActiveRefreshTokenCount(userUuid: string): Promise<number> {
  const result = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(refresh_tokens)
    .where(
      and(
        eq(refresh_tokens.user_uuid, userUuid),
        eq(refresh_tokens.is_revoked, false),
        gt(refresh_tokens.expires_at, sql`NOW()`)
      )
    )

  return Number(result[0]?.count || 0)
}

/**
 * Revoke all refresh tokens for tokens created by a specific user within an organization
 * Called when a member leaves the organization
 * @param ownerId - Organization ID (org_xxx)
 * @param createdBy - User ID of the member who left
 * @returns Number of refresh tokens revoked
 */
export async function revokeRefreshTokensByCreator(
  ownerId: string,
  createdBy: string
): Promise<number> {
  console.log(`[REFRESH-TOKEN] Revoking refresh tokens for creator ${createdBy} in org ${ownerId}`)

  // Revoke refresh tokens whose access tokens belong to the org and were created by the leaving member
  const result = await db
    .update(refresh_tokens)
    .set({ is_revoked: true })
    .where(
      and(
        eq(refresh_tokens.is_revoked, false),
        sql`${refresh_tokens.access_token_id} IN (
          SELECT ${tokens.id}
          FROM ${tokens}
          WHERE ${tokens.owner_id} = ${ownerId}
            AND ${tokens.created_by} = ${createdBy}
        )`
      )
    )
    .returning({ id: refresh_tokens.id })

  const revokedCount = result.length
  console.log(`[REFRESH-TOKEN] Revoked ${revokedCount} refresh tokens for creator ${createdBy} in org ${ownerId}`)
  return revokedCount
}
