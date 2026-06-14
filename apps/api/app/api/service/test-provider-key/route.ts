/**
 * Service: test whether a provider API key works, through our real serving code.
 * POST /api/service/test-provider-key   { provider, apiKey } → { verdict }
 * Auth: Authorization: Bearer {MACHINE_VERIFICATION_TOKEN}
 *
 * Single source of truth for key testing — called server-to-server by the BYOK
 * studio-key test (dashboard) and the platform-key test (admin). Never exposed
 * to clients/games.
 */
import { type NextRequest, NextResponse } from "next/server"
import { testProviderKey } from "@/lib/ai/test-provider-key"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  const machineToken = process.env.MACHINE_VERIFICATION_TOKEN
  if (!machineToken) {
    return NextResponse.json({ error: "server not configured" }, { status: 500 })
  }
  const authHeader = req.headers.get("authorization") ?? ""
  if (!authHeader.startsWith("Bearer ") || authHeader.slice(7) !== machineToken) {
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
