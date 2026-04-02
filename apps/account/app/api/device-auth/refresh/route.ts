/**
 * POST /api/device-auth/refresh
 *
 * Legacy compatibility route used by Unity SDK.
 * Proxies to POST /api/oauth/token with grant_type=refresh_token.
 *
 * Request body: { refresh_token, game_id? }
 * Response: { access_token, refresh_token?, expires_in }
 */

import { NextRequest } from "next/server"
import { POST as tokenPost, OPTIONS as tokenOptions } from "@/app/api/oauth/token/route"

export async function OPTIONS(request: NextRequest) {
  return tokenOptions(request)
}

export async function POST(request: NextRequest) {
  const body = await request.json()

  // Rewrite request as grant_type=refresh_token for the token endpoint
  const rewrittenRequest = new NextRequest(request.url, {
    method: 'POST',
    headers: request.headers,
    body: JSON.stringify({
      grant_type: 'refresh_token',
      refresh_token: body.refresh_token,
    }),
  })

  return tokenPost(rewrittenRequest)
}
