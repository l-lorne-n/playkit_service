import "server-only"

import type { EncryptedProviderKeys } from "@playkit/db"

/**
 * Direct REST API access to Vercel Edge Config from the admin write path.
 *
 * Why not the `@vercel/edge-config` SDK: the SDK reads through Vercel's CDN
 * cache, which is *intentionally* eventually consistent — fine for runtime
 * reads, but for the admin we want read-after-write semantics so a fresh
 * PATCH is immediately visible in the table.
 *
 * Auth: `VERCEL_API_TOKEN` is a team-scoped Vercel access token (write
 * permission on the Edge Config). `VERCEL_EDGE_CONFIG_ID` is the target
 * config id (e.g. `ecfg_…`). `VERCEL_TEAM_ID` is required when the config is
 * scoped to a team (almost always true on Pro/Enterprise).
 */

const ITEM_KEY = "provider_keys"

function requireEnv(name: string): string {
  const v = process.env[name]
  if (!v) throw new Error(`Missing required env: ${name}`)
  return v
}

function endpoint(): string {
  const id = requireEnv("VERCEL_EDGE_CONFIG_ID")
  const teamId = process.env.VERCEL_TEAM_ID
  return `https://api.vercel.com/v1/edge-config/${id}/items${
    teamId ? `?teamId=${teamId}` : ""
  }`
}

function authHeader(): string {
  return `Bearer ${requireEnv("VERCEL_API_TOKEN")}`
}

/** Read the current `provider_keys` item via REST (uncached, read-after-write). */
export async function readProviderKeysItem(): Promise<EncryptedProviderKeys> {
  const res = await fetch(endpoint(), {
    method: "GET",
    headers: { Authorization: authHeader() },
    cache: "no-store",
  })
  if (!res.ok) {
    throw new Error(
      `Edge Config GET failed (${res.status}): ${await res.text()}`,
    )
  }
  const items = (await res.json()) as { key: string; value: unknown }[]
  const found = items.find((i) => i.key === ITEM_KEY)
  if (!found) return {}
  return (found.value as EncryptedProviderKeys) ?? {}
}

/** Overwrite the `provider_keys` item via PATCH upsert. */
export async function writeProviderKeysItem(
  next: EncryptedProviderKeys,
): Promise<void> {
  const res = await fetch(endpoint(), {
    method: "PATCH",
    headers: {
      Authorization: authHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      items: [{ operation: "upsert", key: ITEM_KEY, value: next }],
    }),
    cache: "no-store",
  })
  if (!res.ok) {
    throw new Error(
      `Edge Config PATCH failed (${res.status}): ${await res.text()}`,
    )
  }
}
