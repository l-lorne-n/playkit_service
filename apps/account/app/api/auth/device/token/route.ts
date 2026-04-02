/**
 * POST /api/auth/device/token
 *
 * Legacy compatibility route used by Unreal SDK Runtime.
 * Proxies to POST /api/oauth/token.
 *
 * Unreal sends: { client_id, device_code, grant_type, code_verifier }
 * The token endpoint already supports this format natively.
 */

import { NextRequest } from "next/server"
import { POST as tokenPost, OPTIONS as tokenOptions } from "@/app/api/oauth/token/route"

export async function OPTIONS(request: NextRequest) {
  return tokenOptions(request)
}

export async function POST(request: NextRequest) {
  return tokenPost(request)
}
