/**
 * Internal: test whether a provider API key works, through our real serving code.
 * POST /api/internal/test-provider-key   { provider, apiKey } → { verdict }
 *
 * Single source of truth for key testing — called server-to-server by the BYOK
 * studio-key test (dashboard) and the platform-key test (admin). Guarded by a
 * shared secret (INTERNAL_API_SECRET); never exposed to clients/games.
 */
import { type NextRequest, NextResponse } from "next/server"
import { testProviderKey } from "@/lib/ai/test-provider-key"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  const secret = process.env.INTERNAL_API_SECRET
  if (!secret) {
    return NextResponse.json({ error: "internal test unavailable" }, { status: 503 })
  }
  if (req.headers.get("x-internal-secret") !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  let provider: string, apiKey: string
  try {
    const body = await req.json()
    provider = String(body.provider ?? "")
    apiKey = String(body.apiKey ?? "")
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 })
  }
  if (!provider || !apiKey) {
    return NextResponse.json({ error: "provider and apiKey required" }, { status: 400 })
  }

  const verdict = await testProviderKey(provider, apiKey)
  return NextResponse.json({ verdict })
}
