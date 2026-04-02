/**
 * GET /api/device-auth/session-info
 *
 * Legacy compatibility route. Proxies to /api/internal/device-auth/session-info.
 * Called by the consent page (browser-side) via api app forwarding.
 */

import { NextRequest } from "next/server"
import { GET as sessionInfoGet } from "@/app/api/internal/device-auth/session-info/route"

export async function GET(request: NextRequest) {
  return sessionInfoGet(request)
}
