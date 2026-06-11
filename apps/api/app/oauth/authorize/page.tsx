import { redirect } from "next/navigation"

/**
 * Legacy authorize entry. The OAuth/device authorization UI lives on the
 * authenticator (apps/account) — newly issued verification URLs already point
 * there, but device-code links cached by older clients may still target this
 * host, so forward them with the query intact instead of 404ing.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") qs.set(key, value)
    else if (Array.isArray(value)) for (const v of value) qs.append(key, v)
  }
  const base = process.env.NEXT_PUBLIC_AUTHENTICATOR_URL || "https://authenticator.playkit.ai"
  const query = qs.toString()
  redirect(`${base}/oauth/authorize${query ? `?${query}` : ""}`)
}
