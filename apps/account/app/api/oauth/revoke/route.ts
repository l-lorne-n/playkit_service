/**
 * POST /api/oauth/revoke
 *
 * RFC 7009 - OAuth 2.0 Token Revocation
 *
 * Revoke an access token or refresh token.
 * Per OAuth 2.0 spec, always returns 200 even on failure.
 */

import { NextRequest } from "next/server"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { revokeRefreshToken } from "@playkit/db/operations/refresh-tokens"
import { db } from "@playkit/db"
import { tokens } from "@playkit/db/schema"
import { eq } from "@playkit/db/orm"

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true)
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { token, token_type_hint } = body

    if (!token) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'token parameter is required' },
        { status: 400 }, request, true
      )
    }

    // Try to revoke based on token prefix or hint
    if (token.startsWith('rt-') || token_type_hint === 'refresh_token') {
      await revokeRefreshToken(token)
    } else {
      // Revoke access token
      await db.update(tokens).set({ is_active: false }).where(eq(tokens.id, token))
    }

    return createCorsResponse({ success: true }, {}, request, true)
  } catch (error) {
    console.error('[oauth/revoke] Error:', error)
    // Per RFC 7009, always return success
    return createCorsResponse({ success: true }, {}, request, true)
  }
}
