/**
 * Server-to-server caller for the api app's provider-key test. Shared by admin
 * and dashboard so neither duplicates the call.
 */

export type KeyTestVerdict = "ok" | "invalid" | "no_balance" | "unreachable" | "unsupported"

/**
 * Test a provider key through the api app's canonical key-test (which runs our
 * real serving code). Returns a verdict, or "unreachable" if the service call
 * itself fails — never throws, so callers can surface it uniformly.
 *
 * Auth uses the existing machine token (Bearer MACHINE_VERIFICATION_TOKEN), the
 * same scheme as the other /api/service/* server-to-server endpoints.
 */
export async function testProviderKeyViaApi(
  provider: string,
  apiKey: string,
): Promise<KeyTestVerdict> {
  const base = process.env.NEXT_PUBLIC_API_URL
  const token = process.env.MACHINE_VERIFICATION_TOKEN
  if (!base || !token) return "unreachable"

  try {
    const res = await fetch(`${base.replace(/\/+$/, "")}/api/service/test-provider-key`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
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
