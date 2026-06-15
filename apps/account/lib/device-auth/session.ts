/**
 * Device Auth Session management
 * CRUD operations for Device Authorization Flow sessions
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
 * Generate a user_code for RFC 8628 device authorization
 * Format: XXXX-XXXX (8 chars, easy to type)
 */
export function generateUserCode(): string {
  const chars = 'BCDFGHJKLMNPQRSTVWXZ'  // No vowels to avoid offensive words
  let code = ''
  const array = new Uint8Array(8)
  crypto.getRandomValues(array)
  for (let i = 0; i < 8; i++) {
    code += chars[array[i] % chars.length]
  }
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

/**
 * Create a Device Auth Session
 * For global developer scope (developer:full without gameId), pass gameId as null
 */
export async function createDeviceAuthSession(params: {
  gameId?: string | null
  codeChallenge: string
  codeChallengeMethod?: string
  scope?: string   // RFC6749 space-delimited scope set; column is plain text
  clientIp?: string
  clientUserAgent?: string
  clientId?: string
  sdkType?: string   // 发起方 SDK（X-SDK-Type 头）
  userCode?: string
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
    userCode,
  } = params

  const sessionId = `${SESSION_PREFIX}-${generateUUID()}`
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

export async function getDeviceAuthSession(sessionId: string): Promise<DeviceAuthSession | null> {
  const result = await db
    .select()
    .from(device_auth_sessions)
    .where(eq(device_auth_sessions.id, sessionId))
    .limit(1)

  return (result[0] as DeviceAuthSession) || null
}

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

export async function updatePollTime(sessionId: string): Promise<{ ok: boolean; session: DeviceAuthSession | null }> {
  const session = await getDeviceAuthSession(sessionId)
  if (!session) return { ok: false, session: null }

  if (session.last_polled_at) {
    const lastPolled = new Date(session.last_polled_at)
    const now = new Date()
    const diffSeconds = (now.getTime() - lastPolled.getTime()) / 1000
    if (diffSeconds < session.poll_interval_seconds - 1) {
      return { ok: false, session }
    }
  }

  await db
    .update(device_auth_sessions)
    .set({ last_polled_at: sql`NOW()` })
    .where(eq(device_auth_sessions.id, sessionId))

  return { ok: true, session }
}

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

export async function cleanupOldSessions(daysOld: number = 7): Promise<number> {
  const result = await db
    .delete(device_auth_sessions)
    .where(sql`${device_auth_sessions.created_at} < NOW() - INTERVAL '${sql.raw(daysOld.toString())} days'`)
    .returning({ id: device_auth_sessions.id })

  return result.length
}
