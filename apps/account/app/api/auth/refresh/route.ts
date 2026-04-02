/**
 * POST /api/auth/refresh
 *
 * Legacy compatibility route used by JS SDK.
 * Proxies to POST /api/oauth/token with grant_type=refresh_token.
 *
 * Request body: { refresh_token }
 * Response: { access_token, token_type, expires_in, refresh_token, refresh_expires_in, scope }
 */

import { NextRequest } from "next/server"
import { POST as tokenPost, OPTIONS as tokenOptions } from "@/app/api/oauth/token/route"

export async function OPTIONS(request: NextRequest) {
  return tokenOptions(request)
}

export async function POST(request: NextRequest) {
  const body = await request.json()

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
