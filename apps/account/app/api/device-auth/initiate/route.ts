/**
 * POST /api/device-auth/initiate
 *
 * Legacy compatibility route used by JS SDK and Unity SDK.
 * Proxies to POST /api/oauth/device (RFC 8628).
 *
 * Request body: { game_id, code_challenge, code_challenge_method, scope, client_id?, client_secret? }
 * Response: { session_id, auth_url, poll_interval, expires_in, game, ... }
 */

import { NextRequest } from "next/server"
import { POST as devicePost, OPTIONS as deviceOptions } from "@/app/api/oauth/device/route"

export async function OPTIONS(request: NextRequest) {
  return deviceOptions(request)
}

export async function POST(request: NextRequest) {
  return devicePost(request)
}
