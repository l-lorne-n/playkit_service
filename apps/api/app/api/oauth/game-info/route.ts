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
  }, {
    status: 503,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    }
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

/* ============================================
 * ORIGINAL IMPLEMENTATION - COMMENTED OUT
 * ============================================

import { NextRequest, NextResponse } from 'next/server';
import { getGameById } from '@playkit/db/operations/games';

// GET /api/oauth/game-info
// Public endpoint to get basic game information for OAuth flow
//
// Query params:
// - game_id: The game UUID

export async function GET(request: NextRequest) {
  // Add CORS headers for cross-origin requests
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };

  try {
    const searchParams = request.nextUrl.searchParams;
    const gameId = searchParams.get('game_id');

    if (!gameId) {
      return NextResponse.json(
        {
          error: 'invalid_request',
          error_description: 'Missing game_id parameter',
        },
        { status: 400, headers: corsHeaders }
      );
    }

    // Get game info (without requiring authentication)
    const game = await getGameById(gameId);

    if (!game) {
      return NextResponse.json(
        {
          error: 'invalid_game',
          error_description: 'Game not found',
        },
        { status: 404, headers: corsHeaders }
      );
    }

    // Return only public game information
    return NextResponse.json(
      {
        id: game.id,
        name: game.name,
        description: game.description,
        icon: game.icon,
      },
      { headers: corsHeaders }
    );
  } catch (error) {
    console.error('[OAuth GameInfo] Error:', error);
    return NextResponse.json(
      {
        error: 'server_error',
        error_description: 'Failed to fetch game information',
      },
      { status: 500, headers: corsHeaders }
    );
  }
}

// Handle OPTIONS preflight request
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

*/
