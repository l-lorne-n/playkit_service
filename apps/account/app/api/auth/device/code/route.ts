/**
 * POST /api/auth/device/code
 *
 * Legacy compatibility route used by Unreal SDK Runtime.
 * Translates Unreal's field names to POST /api/oauth/device format.
 *
 * Unreal sends: { client_id (as game_id), scope, code_challenge, code_challenge_method }
 * Maps client_id -> game_id, then proxies to /api/oauth/device
 */

import { NextRequest } from "next/server"
import { POST as devicePost, OPTIONS as deviceOptions } from "@/app/api/oauth/device/route"

export async function OPTIONS(request: NextRequest) {
  return deviceOptions(request)
}

export async function POST(request: NextRequest) {
  const body = await request.json()

  // Unreal SDK sends client_id as the game identifier
  const rewrittenRequest = new NextRequest(request.url, {
    method: 'POST',
    headers: request.headers,
    body: JSON.stringify({
      game_id: body.client_id || body.game_id,
      scope: body.scope,
      code_challenge: body.code_challenge,
      code_challenge_method: body.code_challenge_method || 'S256',
    }),
  })

  return devicePost(rewrittenRequest)
}
