/**
 * Device Auth Session 管理
 *
 * 用于 Device Authorization Flow 的 session CRUD 操作
 */

import { generateUUID } from "@playkit/db"
import { db } from "@playkit/db"
import { device_auth_sessions } from "@playkit/db/schema"
import { eq, and, sql } from "@playkit/db/orm"
import { DeviceAuthSession } from "@playkit/db"
import { withDbRetry } from "@playkit/db/utils"
import { SCOPES } from "@/lib/auth/scope"

const SESSION_PREFIX = 'das'
const SESSION_EXPIRY_MINUTES = 10
const DEFAULT_POLL_INTERVAL = 5

/**
 * 创建 Device Auth Session
 * For global developer scope (developer:full without gameId), pass gameId as null or undefined
 */
export async function createDeviceAuthSession(params: {
  gameId?: string | null  // null/undefined for global developer scope
  codeChallenge: string
  codeChallengeMethod?: string
  // RFC 6749 §3.3 space-delimited scope grant (one bundle alias for the legacy
  // single-scope flows, or a space-delimited atom/alias set for granular
  // requests). Validated/normalized by the caller via parseScopeRequest +
  // formatScopeList from @playkit/auth/scopes.
  scope?: string
  clientIp?: string
  clientUserAgent?: string
  clientId?: string  // 来源客户端标识
  sdkType?: string   // 发起方 SDK（X-SDK-Type 头）
}): Promise<DeviceAuthSession> {
  const {
    gameId,
    codeChallenge,
    codeChallengeMethod = 'S256',
    scope = SCOPES.PLAYER_PLAY,
    clientIp,
    clientUserAgent,
    clientId,
    sdkType,
  } = params

  const sessionId = `${SESSION_PREFIX}-${generateUUID()}`

  // Note: We need to explicitly cast NULL values to avoid PostgreSQL type inference issues
  // game_id column is UUID type, so cast to uuid (null is allowed for global developer scope)
  const gameIdValue = gameId || null

  // Wrap in withDbRetry so transient pg connection errors (CONNECTION_CLOSED,
  // ECONNRESET, etc.) surface as retried failures rather than hanging until the
  // serverless gateway returns 502 with no logs.
  const result = await withDbRetry(() =>
    db
      .insert(device_auth_sessions)
      .values({
        id: sessionId,
        game_id: gameIdValue,
        code_challenge: codeChallenge,
        code_challenge_method: codeChallengeMethod,
        scope,
        status: 'pending',
        poll_interval_seconds: DEFAULT_POLL_INTERVAL,
        expires_at: sql`NOW() + INTERVAL '10 minutes'`,
        client_ip: clientIp || null,
        client_user_agent: clientUserAgent || null,
        client_id: clientId || null,
        sdk_type: sdkType ? sdkType.slice(0, 32) : null,
      })
      .returning()
  )

  return result[0] as DeviceAuthSession
}

/**
 * 获取 Device Auth Session
 */
export async function getDeviceAuthSession(sessionId: string): Promise<DeviceAuthSession | null> {
  const result = await db
    .select()
    .from(device_auth_sessions)
    .where(eq(device_auth_sessions.id, sessionId))
    .limit(1)

  return (result[0] as DeviceAuthSession) || null
}

/**
 * 获取待处理的有效 Session (用于授权页面)
 */
export async function getPendingSession(sessionId: string): Promise<DeviceAuthSession | null> {
  const result = await db
    .select()
    .from(device_auth_sessions)
    .where(
      and(
        eq(device_auth_sessions.id, sessionId),
        eq(device_auth_sessions.status, 'pending'),
        sql`${device_auth_sessions.expires_at} > NOW()`
      )
    )
    .limit(1)

  return (result[0] as DeviceAuthSession) || null
}

/**
 * 更新 Session 的最后轮询时间
 * 返回 true 表示满足轮询间隔要求，false 表示轮询过快
 */
export async function updatePollTime(sessionId: string): Promise<{ ok: boolean; session: DeviceAuthSession | null }> {
  // 首先获取 session 检查状态和轮询间隔
  const session = await getDeviceAuthSession(sessionId)

  if (!session) {
    return { ok: false, session: null }
  }

  // 检查轮询间隔
  if (session.last_polled_at) {
    const lastPolled = new Date(session.last_polled_at)
    const now = new Date()
    const diffSeconds = (now.getTime() - lastPolled.getTime()) / 1000

    if (diffSeconds < session.poll_interval_seconds - 1) {
      // 轮询过快（允许 1 秒误差）
      return { ok: false, session }
    }
  }

  // 更新最后轮询时间
  await db
    .update(device_auth_sessions)
    .set({ last_polled_at: sql`NOW()` })
    .where(eq(device_auth_sessions.id, sessionId))

  return { ok: true, session }
}

/**
 * 授权 Session (用户同意后调用)
 */
export async function authorizeSession(
  sessionId: string,
  userUuid: string,
  tokenId: string
): Promise<DeviceAuthSession | null> {
  const result = await db
    .update(device_auth_sessions)
    .set({
      status: 'authorized',
      user_uuid: userUuid,
      token_id: tokenId,
      authorized_at: sql`NOW()`,
    })
    .where(
      and(
        eq(device_auth_sessions.id, sessionId),
        eq(device_auth_sessions.status, 'pending'),
        sql`${device_auth_sessions.expires_at} > NOW()`
      )
    )
    .returning()

  return (result[0] as DeviceAuthSession) || null
}

/**
 * 拒绝 Session (用户拒绝授权)
 */
export async function denySession(sessionId: string): Promise<DeviceAuthSession | null> {
  const result = await db
    .update(device_auth_sessions)
    .set({ status: 'denied' })
    .where(
      and(
        eq(device_auth_sessions.id, sessionId),
        eq(device_auth_sessions.status, 'pending')
      )
    )
    .returning()

  return (result[0] as DeviceAuthSession) || null
}

/**
 * 消费 Session (轮询获取 token 后标记为已消费)
 */
export async function consumeSession(sessionId: string): Promise<DeviceAuthSession | null> {
  const result = await db
    .update(device_auth_sessions)
    .set({ status: 'consumed' })
    .where(
      and(
        eq(device_auth_sessions.id, sessionId),
        eq(device_auth_sessions.status, 'authorized')
      )
    )
    .returning()

  return (result[0] as DeviceAuthSession) || null
}

/**
 * 将过期的 pending session 标记为 expired
 */
export async function expireSessions(): Promise<number> {
  const result = await db
    .update(device_auth_sessions)
    .set({ status: 'expired' })
    .where(
      and(
        eq(device_auth_sessions.status, 'pending'),
        sql`${device_auth_sessions.expires_at} <= NOW()`
      )
    )
    .returning({ id: device_auth_sessions.id })

  return result.length
}

/**
 * 清理旧 Session (可由定时任务调用)
 */
export async function cleanupOldSessions(daysOld: number = 7): Promise<number> {
  const result = await db
    .delete(device_auth_sessions)
    .where(sql`${device_auth_sessions.created_at} < NOW() - INTERVAL '${sql.raw(daysOld.toString())} days'`)
    .returning({ id: device_auth_sessions.id })

  return result.length
}
