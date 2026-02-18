/**
 * OAuth flow is temporarily disabled.
 * Use device-auth flow instead: POST /api/device-auth/initiate
 */

import { NextRequest, NextResponse } from 'next/server';
import { handleCorsOptions, createCorsResponse } from '@/lib/cors';

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request);
}

export async function POST(request: NextRequest) {
  return createCorsResponse({
    error: 'oauth_disabled',
    error_description: 'OAuth flow is disabled. Use device-auth instead.',
    alternative: '/api/device-auth/initiate'
  }, { status: 503 });
}

/* ============================================
 * ORIGINAL IMPLEMENTATION - COMMENTED OUT
 * ============================================

import { NextRequest, NextResponse } from 'next/server';
import { verifyAndConsumeCode } from '@/lib/oauth/authorization-code';
import { db } from '@playkit/db';
import { tokens } from '@playkit/db/schema';
import { eq, and, sql } from 'drizzle-orm';
import { handleCorsOptions, createCorsResponse } from '@/lib/cors';
import { captureAuthError } from "@playkit/common/sentry";
import { getRefreshTokenByAccessToken, createRefreshToken } from '@playkit/db/operations/refresh-tokens';
import { getRefreshTokenExpiresSec } from '@playkit/db/operations/token-config';

// POST /api/oauth/token
// OAuth Token Endpoint
//
// Exchanges an authorization code for an access token

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request);
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { grant_type, code, code_verifier, redirect_uri } = body;

    console.log('[OAuth Token] Request:', {
      grant_type,
      hasCode: !!code,
      hasVerifier: !!code_verifier,
      redirectUri: redirect_uri,
    });

    // Validate grant_type
    if (grant_type !== 'authorization_code') {
      return createCorsResponse(
        {
          error: 'unsupported_grant_type',
          error_description: 'Only authorization_code grant type is supported',
        },
        { status: 400 }
      );
    }

    // Validate required parameters
    if (!code || !code_verifier) {
      return createCorsResponse(
        {
          error: 'invalid_request',
          error_description: 'code and code_verifier are required',
        },
        { status: 400 }
      );
    }

    // Verify and consume the authorization code
    const auth = await verifyAndConsumeCode(code, code_verifier);

    if (!auth) {
      return createCorsResponse(
        {
          error: 'invalid_grant',
          error_description: 'Invalid or expired authorization code',
        },
        { status: 400 }
      );
    }

    // Verify redirect_uri matches
    if (redirect_uri && auth.redirectUri !== redirect_uri) {
      return createCorsResponse(
        {
          error: 'invalid_grant',
          error_description: 'redirect_uri mismatch',
        },
        { status: 400 }
      );
    }

    // Get the game-specific player token that was created during consent
    // The token should already exist from the consent step
    const tokenResults = await db
      .select()
      .from(tokens)
      .where(
        and(
          eq(tokens.user_uuid, auth.userUuid),
          eq(tokens.game_id, auth.gameId),
          eq(tokens.token_type, 'player'),
          eq(tokens.is_active, true),
          sql`(${tokens.expires_at} IS NULL OR ${tokens.expires_at} > NOW())`
        )
      )
      .orderBy(sql`${tokens.created_at} DESC`)
      .limit(1);

    const token = tokenResults[0];

    if (!token) {
      console.error('[OAuth Token] No active token found for user:', auth.userUuid, 'game:', auth.gameId);
      return createCorsResponse(
        {
          error: 'invalid_grant',
          error_description: 'No active token found',
        },
        { status: 400 }
      );
    }

    // Calculate expires_in (time until token expires)
    const expiresIn = token.expires_at
      ? Math.floor((new Date(token.expires_at).getTime() - Date.now()) / 1000)
      : null; // No expiry for game-specific tokens

    // Get or create refresh token
    let refreshToken = await getRefreshTokenByAccessToken(token.id);
    if (!refreshToken) {
      console.log('[OAuth Token] Creating new refresh token for access token:', token.id);
      refreshToken = await createRefreshToken(
        token.id,
        auth.userUuid,
        auth.gameId,
        token.channel || 'external_auth'
      );
    }

    console.log('[OAuth Token] Token issued successfully with refresh token, scope:', auth.scope);

    // Return access token response with refresh token and scope
    return createCorsResponse({
      access_token: token.id,
      token_type: 'Bearer',
      expires_in: expiresIn,
      refresh_token: refreshToken.id,
      refresh_expires_in: getRefreshTokenExpiresSec(),
      scope: auth.scope,
    });
  } catch (error) {
    console.error('[OAuth Token] Error:', error);
    await captureAuthError(error, "oauth_token")
    return createCorsResponse(
      {
        error: 'server_error',
        error_description: 'Internal server error',
      },
      { status: 500 }
    );
  }
}

*/
