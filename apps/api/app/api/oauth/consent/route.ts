/**
 * OAuth flow is temporarily disabled.
 * Use device-auth flow instead: POST /api/device-auth/initiate
 */

import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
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
import { createAuthorizationCode } from '@/lib/oauth/authorization-code';
import { createPlayerToken, createDeveloperTokenWithExpiry } from '@playkit/db/operations/tokens';
import { buildRedirectUri } from '@/lib/oauth/redirect-uri';
import { getGameById } from '@playkit/db/operations/games';
import { SCOPES, getTokenTypeForScope, requiresOwnership } from '@/lib/auth/scope';
import { captureAuthError } from '@playkit/common/sentry';

// POST /api/oauth/consent
// Handle user consent for OAuth authorization
//
// This endpoint is called when the user clicks "Allow" or "Deny"
// on the consent page.

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        {
          error: 'unauthorized',
          error_description: 'User not authenticated',
        },
        { status: 401 }
      );
    }

    const body = await request.json();
    const {
      game_id,
      redirect_uri,
      state,
      code_challenge,
      approved,
      scope = SCOPES.PLAYER_PLAY,  // 默认 player:play
    } = body;

    console.log('[OAuth Consent] User:', userId, 'Game:', game_id, 'Approved:', approved, 'Scope:', scope);

    // Validate required parameters
    if (!game_id || !redirect_uri || !code_challenge) {
      return NextResponse.json(
        {
          error: 'invalid_request',
          error_description: 'Missing required parameters',
        },
        { status: 400 }
      );
    }

    // Validate scope
    const validScopes = [SCOPES.PLAYER_PLAY, SCOPES.DEVELOPER_FULL];
    if (!validScopes.includes(scope)) {
      return NextResponse.json(
        {
          error: 'invalid_scope',
          error_description: 'Invalid scope',
        },
        { status: 400 }
      );
    }

    // User denied authorization
    if (!approved) {
      console.log('[OAuth Consent] User denied authorization');

      // For postmessage mode, return error directly
      if (redirect_uri === 'postmessage') {
        return NextResponse.json({
          error: 'access_denied',
          error_description: 'User denied authorization',
          ...(state && { state }),
        });
      }

      // For regular redirect, build URL
      const errorUrl = buildRedirectUri(redirect_uri, {
        error: 'access_denied',
        error_description: 'User denied authorization',
        ...(state && { state }),
      });

      return NextResponse.json({
        redirect_uri: errorUrl,
      });
    }

    // User approved → Verify permissions and create token
    // For developer:full scope, verify game ownership
    if (requiresOwnership(scope)) {
      const game = await getGameById(game_id);
      if (!game) {
        return NextResponse.json(
          {
            error: 'invalid_request',
            error_description: 'Game not found',
          },
          { status: 404 }
        );
      }
      if (game.user_id !== userId) {
        return NextResponse.json(
          {
            error: 'access_denied',
            error_description: 'Only game owner can request developer:full scope',
          },
          { status: 403 }
        );
      }
    }

    // Create token based on scope
    const tokenType = getTokenTypeForScope(scope);
    console.log('[OAuth Consent] Creating', tokenType, 'token with scope:', scope);

    let token;
    if (tokenType === 'developer') {
      token = await createDeveloperTokenWithExpiry(game_id, userId, 'external_auth', scope);
    } else {
      token = await createPlayerToken(game_id, userId, 'external_auth', scope);
    }

    // Generate authorization code
    const code = await createAuthorizationCode({
      userUuid: userId,
      gameId: game_id,
      redirectUri: redirect_uri,
      state,
      codeChallenge: code_challenge,
      scope,
    });

    console.log('[OAuth Consent] Authorization code issued');

    // For postmessage mode, return code directly
    if (redirect_uri === 'postmessage') {
      return NextResponse.json({
        code,
        ...(state && { state }),
      });
    }

    // For regular redirect, build URL
    const successUrl = buildRedirectUri(redirect_uri, {
      code,
      ...(state && { state }),
    });

    return NextResponse.json({
      redirect_uri: successUrl,
    });
  } catch (error) {
    console.error('[OAuth Consent] Error:', error);
    await captureAuthError(error, "oauth_consent");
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
