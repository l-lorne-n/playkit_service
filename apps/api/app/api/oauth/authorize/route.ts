/**
 * OAuth flow is temporarily disabled.
 * Use device-auth flow instead: POST /api/device-auth/initiate
 */

import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  return NextResponse.json({
    error: 'oauth_disabled',
    error_description: 'OAuth flow is disabled. Use device-auth instead.',
    alternative: '/api/device-auth/initiate'
  }, { status: 503 });
}

/* ============================================
 * ORIGINAL IMPLEMENTATION - COMMENTED OUT
 * ============================================

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { validateRedirectUri, buildRedirectUri } from '@/lib/oauth/redirect-uri';
import { getGameById } from '@playkit/db/operations/games';
import { getActiveTokenByUserAndChannel } from '@playkit/db/operations/tokens';
import { createAuthorizationCode } from '@/lib/oauth/authorization-code';
import { captureAuthError } from '@playkit/common/sentry';

// GET /api/oauth/authorize
// OAuth Authorization Endpoint
//
// Handles authorization requests and decides whether to:
// 1. Auto-approve (if user has existing token)
// 2. Show consent page (if logged in but no token)
// 3. Show login page (if not logged in)

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    // 1. Parse and validate parameters
    const responseType = searchParams.get('response_type');
    const gameId = searchParams.get('game_id');
    const redirectUri = searchParams.get('redirect_uri');
    const codeChallenge = searchParams.get('code_challenge');
    const codeChallengeMethod = searchParams.get('code_challenge_method');
    const state = searchParams.get('state');
    const scope = searchParams.get('scope') || 'player:play';  // 默认 player:play

    console.log('[OAuth Authorize] Request:', {
      responseType,
      gameId,
      redirectUri,
      hasCodeChallenge: !!codeChallenge,
      scope,
    });

    // Validate response_type
    if (!responseType || responseType !== 'code') {
      return NextResponse.json(
        {
          error: 'unsupported_response_type',
          error_description: 'Only authorization_code flow is supported',
        },
        { status: 400 }
      );
    }

    // Validate game_id (required)
    if (!gameId) {
      return NextResponse.json(
        {
          error: 'invalid_request',
          error_description: 'game_id is required',
        },
        { status: 400 }
      );
    }

    // Validate redirect_uri
    if (!redirectUri || !validateRedirectUri(redirectUri)) {
      return NextResponse.json(
        {
          error: 'invalid_request',
          error_description: 'invalid redirect_uri',
        },
        { status: 400 }
      );
    }

    // Validate PKCE (required for security)
    if (!codeChallenge || codeChallengeMethod !== 'S256') {
      return NextResponse.json(
        {
          error: 'invalid_request',
          error_description: 'PKCE required: code_challenge with S256 method',
        },
        { status: 400 }
      );
    }

    // Validate scope (only allow valid scopes)
    const validScopes = ['player:play', 'developer:full'];
    if (!validScopes.includes(scope)) {
      return NextResponse.json(
        {
          error: 'invalid_scope',
          error_description: 'Invalid scope. Allowed: player:play, developer:full',
        },
        { status: 400 }
      );
    }

    // 2. Verify game exists
    const game = await getGameById(gameId);
    if (!game) {
      return NextResponse.json(
        {
          error: 'invalid_request',
          error_description: 'Game not found',
        },
        { status: 404 }
      );
    }

    // 3. Check user authentication status
    const { userId } = await auth();

    // Not logged in → Return login required response
    if (!userId) {
      console.log('[OAuth Authorize] User not logged in, showing login page');
      return NextResponse.json({
        requires_login: true,
        game: {
          id: game.id,
          name: game.name,
          icon: game.icon_url || null,
          description: game.description || null,
        },
        scope,
      });
    }

    // 4. Logged in → Check for existing active token for this specific game
    // NOTE: external_auth tokens are game-specific, not global
    const existingToken = await getActiveTokenByUserAndChannel(userId, 'external_auth');

    // Has token for this game with matching scope → Auto-approve and redirect (user-invisible flow)
    // Note: Only auto-approve if token scope matches or is more permissive
    const canAutoApprove = existingToken
      && existingToken.game_id === gameId
      && (existingToken.scope === scope || existingToken.scope === 'developer:full');

    if (canAutoApprove) {
      console.log('[OAuth Authorize] Existing token found for game, auto-approving');

      const code = await createAuthorizationCode({
        userUuid: userId,
        gameId,
        redirectUri,
        state: state || undefined,
        codeChallenge,
        scope,
      });

      const redirectUrl = buildRedirectUri(redirectUri, {
        code,
        ...(state && { state }),
      });

      // Redirect directly
      return NextResponse.redirect(redirectUrl);
    }

    // No token → Return consent required response
    console.log('[OAuth Authorize] No token, showing consent page');
    return NextResponse.json({
      requires_consent: true,
      user: {
        id: userId,
      },
      game: {
        id: game.id,
        name: game.name,
        icon: game.icon_url || null,
        description: game.description || null,
      },
      scope,
    });
  } catch (error) {
    console.error('[OAuth Authorize] Error:', error);
    await captureAuthError(error, "oauth_authorize");
    return NextResponse.json(
      {
        error: 'server_error',
        error_description: 'Internal server error',
      },
      { status: 500 }
    );
  }
}

*/
