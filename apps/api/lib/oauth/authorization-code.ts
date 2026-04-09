/**
 * OAuth Authorization Code Management
 * Handles creation, verification, and consumption of authorization codes
 */

import { db } from '@playkit/db';
import { external_auth_authorizations } from '@playkit/db/schema';
import { eq, and, sql } from '@playkit/db/orm';
import { verifyCodeChallenge } from './pkce';

export interface AuthorizationCode {
  id: string;
  user_uuid: string;
  game_id: string;
  code: string;
  redirect_uri: string;
  state: string | null;
  scope: string;
  code_challenge: string;
  code_challenge_method: string;
  expires_at: string;
  used: boolean;
  used_at: string | null;
  created_at: string;
}

export interface CreateAuthCodeParams {
  userUuid: string;
  gameId: string;
  redirectUri: string;
  state?: string;
  codeChallenge: string;
  scope?: string;  // 权限范围，默认 'player:play'
}

export interface AuthCodeData {
  userUuid: string;
  gameId: string;
  redirectUri: string;
  scope: string;  // 权限范围
}

/**
 * Generate a random authorization code
 */
function generateAuthCode(): string {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32));
  const hexString = Array.from(randomBytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  return `eac-${hexString}`;
}

/**
 * Create a new authorization code
 * @param params Authorization code parameters
 * @returns The generated authorization code string
 */
export async function createAuthorizationCode(
  params: CreateAuthCodeParams
): Promise<string> {
  const code = generateAuthCode();
  const scope = params.scope || 'player:play';

  const result = await db
    .insert(external_auth_authorizations)
    .values({
      user_uuid: params.userUuid,
      game_id: params.gameId,
      code,
      redirect_uri: params.redirectUri,
      state: params.state || null,
      code_challenge: params.codeChallenge,
      scope,
    })
    .returning({ code: external_auth_authorizations.code });

  console.log('[ExternalAuth] Created authorization code for user:', params.userUuid, 'game:', params.gameId, 'scope:', scope);

  return result[0].code as string;
}

/**
 * Verify and consume an authorization code
 * This validates the code, PKCE verifier, and marks it as used
 * @param code The authorization code
 * @param codeVerifier The PKCE code verifier
 * @returns Authorization data if valid, null otherwise
 */
export async function verifyAndConsumeCode(
  code: string,
  codeVerifier: string
): Promise<AuthCodeData | null> {
  // Fetch the authorization code
  const result = await db
    .select()
    .from(external_auth_authorizations)
    .where(
      and(
        eq(external_auth_authorizations.code, code),
        eq(external_auth_authorizations.used, false),
        sql`${external_auth_authorizations.expires_at} > NOW()`
      )
    )
    .limit(1);

  if (result.length === 0) {
    console.warn('[ExternalAuth] Invalid or expired authorization code');
    return null;
  }

  const auth = result[0] as AuthorizationCode;

  // Verify PKCE code challenge
  const valid = await verifyCodeChallenge(codeVerifier, auth.code_challenge);

  if (!valid) {
    console.warn('[ExternalAuth] PKCE verification failed for code');
    return null;
  }

  // Mark as used (one-time use only)
  await db
    .update(external_auth_authorizations)
    .set({ used: true, used_at: sql`NOW()` })
    .where(eq(external_auth_authorizations.code, code));

  console.log('[ExternalAuth] Authorization code consumed successfully:', code.substring(0, 10) + '...');

  return {
    userUuid: auth.user_uuid,
    gameId: auth.game_id,
    redirectUri: auth.redirect_uri,
    scope: auth.scope || 'player:play',
  };
}

/**
 * Get an authorization code by its value (without consuming it)
 * Used for validation and inspection
 * @param code The authorization code
 * @returns Authorization code data if found and valid
 */
export async function getAuthorizationCode(code: string): Promise<AuthorizationCode | null> {
  const result = await db
    .select()
    .from(external_auth_authorizations)
    .where(
      and(
        eq(external_auth_authorizations.code, code),
        sql`${external_auth_authorizations.expires_at} > NOW()`
      )
    )
    .limit(1);

  return (result[0] as AuthorizationCode) || null;
}

/**
 * Clean up expired and used authorization codes
 * Should be run periodically (e.g., via cron job)
 * @returns Number of codes deleted
 */
export async function cleanupExpiredCodes(): Promise<number> {
  const result = await db
    .delete(external_auth_authorizations)
    .where(
      sql`${external_auth_authorizations.expires_at} < NOW() OR (${external_auth_authorizations.used} = true AND ${external_auth_authorizations.used_at} < NOW() - INTERVAL '1 day')`
    )
    .returning({ id: external_auth_authorizations.id });

  const count = result.length;

  if (count > 0) {
    console.log('[ExternalAuth] Cleaned up', count, 'expired/used authorization codes');
  }

  return count;
}

/**
 * Revoke all authorization codes for a specific user
 * @param userUuid User UUID
 * @returns Number of codes revoked
 */
export async function revokeUserAuthCodes(userUuid: string): Promise<number> {
  const result = await db
    .update(external_auth_authorizations)
    .set({ used: true, used_at: sql`NOW()` })
    .where(
      and(
        eq(external_auth_authorizations.user_uuid, userUuid),
        eq(external_auth_authorizations.used, false)
      )
    )
    .returning({ id: external_auth_authorizations.id });

  const count = result.length;

  if (count > 0) {
    console.log('[ExternalAuth] Revoked', count, 'authorization codes for user:', userUuid);
  }

  return count;
}
