/**
 * Server-to-server caller for the api app's internal endpoints. Shared by admin
 * and dashboard so neither duplicates the call.
 */

export type KeyTestVerdict = "ok" | "invalid" | "no_balance" | "unreachable" | "unsupported"

/**
 * Test a provider key through the api app's canonical key-test (which runs our
 * real serving code). Returns a verdict, or "unreachable" if the internal call
 * itself fails — never throws, so callers can surface it uniformly.
 */
export async function testProviderKeyViaApi(
  provider: string,
  apiKey: string,
): Promise<KeyTestVerdict> {
  const base = process.env.NEXT_PUBLIC_API_URL
  const secret = process.env.INTERNAL_API_SECRET
  if (!base || !secret) return "unreachable"

  try {
    const res = await fetch(`${base.replace(/\/+$/, "")}/api/internal/test-provider-key`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-secret": secret },
      body: JSON.stringify({ provider, apiKey }),
      signal: AbortSignal.timeout(25_000),
    })
    if (!res.ok) return "unreachable"
    const data = (await res.json()) as { verdict?: KeyTestVerdict }
    return data.verdict ?? "unreachable"
  } catch {
    return "unreachable"
  }
}
