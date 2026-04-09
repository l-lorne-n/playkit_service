// 基于数据库的验证会话管理
import { db } from "@playkit/db"
import { verification_sessions } from "@playkit/db/schema"
import { eq, and, gt, sql, count } from "@playkit/db/orm"

export interface VerificationSession {
  id: string
  identifier: string
  identifier_type: 'phone' | 'email'
  clerk_session_id?: string | null
  clerk_session_type?: 'sign_in' | 'sign_up' | null
  code_hash?: string | null  // New: for native verification codes
  clerk_user_id?: string | null  // New: final Clerk user ID after verification
  game_id?: string | null  // For device auth: associate session with a game
  attempts: number
  max_attempts: number
  last_sent_at: string
  created_at: string
  expires_at: string
  is_used: boolean
  ip_address?: string
  user_agent?: string
  clerk_cookies?: string | null
}

export async function createVerificationSession(
  identifier: string,
  identifierType: 'phone' | 'email',
  clerkSessionId: string,
  clerkSessionType: 'sign_in' | 'sign_up',
  ipAddress?: string,
  userAgent?: string,
  clerkCookies?: string
): Promise<VerificationSession> {
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000) // 5分钟后过期

  const result = await db
    .insert(verification_sessions)
    .values({
      identifier,
      identifier_type: identifierType,
      clerk_session_id: clerkSessionId,
      clerk_session_type: clerkSessionType,
      expires_at: expiresAt.toISOString(),
      ip_address: ipAddress || null,
      user_agent: userAgent || null,
      clerk_cookies: clerkCookies || null,
    })
    .returning()

  return result[0] as VerificationSession
}

export async function getVerificationSession(sessionId: string): Promise<VerificationSession | null> {
  const result = await db
    .select()
    .from(verification_sessions)
    .where(
      and(
        eq(verification_sessions.id, sessionId),
        gt(verification_sessions.expires_at, sql`CURRENT_TIMESTAMP`),
        eq(verification_sessions.is_used, false)
      )
    )
    .limit(1)

  return result[0] as VerificationSession || null
}

export async function markSessionAsUsed(sessionId: string): Promise<void> {
  await db
    .update(verification_sessions)
    .set({ is_used: true })
    .where(eq(verification_sessions.id, sessionId))
}

export async function incrementAttempts(sessionId: string): Promise<number> {
  const result = await db
    .update(verification_sessions)
    .set({ attempts: sql`${verification_sessions.attempts} + 1` })
    .where(eq(verification_sessions.id, sessionId))
    .returning({ attempts: verification_sessions.attempts })

  return result[0]?.attempts || 0
}

export async function canSendVerificationCode(identifier: string): Promise<boolean> {
  const oneMinuteAgo = new Date(Date.now() - 60 * 1000)

  const result = await db
    .select({ count: count() })
    .from(verification_sessions)
    .where(
      and(
        eq(verification_sessions.identifier, identifier),
        gt(verification_sessions.last_sent_at, oneMinuteAgo.toISOString())
      )
    )

  const countValue = Number(result[0]?.count || 0)
  return countValue === 0
}

export async function getRateLimitInfo(identifier: string): Promise<{
  recentSessions: number
  oldestSessionTime?: Date
}> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000)

  const result = await db
    .select({
      count: count(),
      oldest_session: sql<string>`MIN(${verification_sessions.created_at})`,
    })
    .from(verification_sessions)
    .where(
      and(
        eq(verification_sessions.identifier, identifier),
        gt(verification_sessions.created_at, oneHourAgo.toISOString())
      )
    )

  return {
    recentSessions: Number(result[0]?.count || 0),
    oldestSessionTime: result[0]?.oldest_session ? new Date(result[0].oldest_session) : undefined
  }
}

export async function cleanupExpiredSessions(): Promise<number> {
  const result = await db
    .delete(verification_sessions)
    .where(
      sql`${verification_sessions.expires_at} < CURRENT_TIMESTAMP OR ${verification_sessions.is_used} = TRUE`
    )
    .returning({ id: verification_sessions.id })

  return result.length
}

export async function getSessionByClerkId(clerkSessionId: string): Promise<VerificationSession | null> {
  const result = await db
    .select()
    .from(verification_sessions)
    .where(
      and(
        eq(verification_sessions.clerk_session_id, clerkSessionId),
        gt(verification_sessions.expires_at, sql`CURRENT_TIMESTAMP`),
        eq(verification_sessions.is_used, false)
      )
    )
    .limit(1)

  return result[0] as VerificationSession || null
}

/**
 * Create verification session with native code hash (new flow)
 * For use with self-managed verification codes (not Clerk simulation)
 */
export async function createNativeVerificationSession(
  identifier: string,
  identifierType: 'phone' | 'email',
  codeHash: string,
  ipAddress?: string,
  userAgent?: string
): Promise<VerificationSession> {
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000) // 5分钟后过期

  const result = await db
    .insert(verification_sessions)
    .values({
      identifier,
      identifier_type: identifierType,
      code_hash: codeHash,
      expires_at: expiresAt.toISOString(),
      ip_address: ipAddress || null,
      user_agent: userAgent || null,
    })
    .returning()

  return result[0] as VerificationSession
}

/**
 * Update session with Clerk user ID after successful verification
 */
export async function updateSessionWithUserId(
  sessionId: string,
  clerkUserId: string
): Promise<void> {
  await db
    .update(verification_sessions)
    .set({
      clerk_user_id: clerkUserId,
      is_used: true,
    })
    .where(eq(verification_sessions.id, sessionId))
}

/**
 * Get session by ID including used sessions (for exchange-jwt lookup)
 * This allows exchange-jwt to verify sessions that have been used for verification
 */
export async function getSessionForTokenExchange(
  sessionId: string
): Promise<VerificationSession | null> {
  const result = await db
    .select()
    .from(verification_sessions)
    .where(
      and(
        eq(verification_sessions.id, sessionId),
        eq(verification_sessions.is_used, true),
        sql`${verification_sessions.clerk_user_id} IS NOT NULL`
      )
    )
    .limit(1)

  return result[0] as VerificationSession || null
}