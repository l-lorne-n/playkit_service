/**
 * GET /api/external-auth/game-info
 *
 * Returns basic game information for the JS SDK's ExternalAuthFlowManager.
 * Used to display game info in the login modal before opening the auth popup.
 *
 * Query: ?game_id=xxx
 * Response: { id, name, description, icon }
 */

import { NextRequest } from "next/server"
import { getGameById } from "@playkit/db"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true)
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const gameId = searchParams.get('game_id')

    if (!gameId) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'game_id is required' },
        { status: 400 }, request, true
      )
    }

    const game = await getGameById(gameId)
    if (!game) {
      return createCorsResponse(
        { error: 'not_found', error_description: 'Game not found' },
        { status: 404 }, request, true
      )
    }

    return createCorsResponse({
      id: game.id,
      name: game.name,
      description: game.description || null,
      icon: game.icon || null,
    }, {}, request, true)

  } catch (error) {
    console.error('[external-auth/game-info] Error:', error)
    return createCorsResponse(
      { error: 'server_error', error_description: 'Internal server error' },
      { status: 500 }, request, true
    )
  }
}
