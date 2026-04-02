/**
 * POST /api/device-auth/consent
 *
 * Legacy compatibility route. Proxies to /api/internal/device-auth/consent.
 * Called by the consent page (browser-side) via api app forwarding.
 * Requires Clerk authentication (same as internal route).
 */

import { NextRequest } from "next/server"
import { POST as consentPost } from "@/app/api/internal/device-auth/consent/route"

export async function POST(request: NextRequest) {
  return consentPost(request)
}
