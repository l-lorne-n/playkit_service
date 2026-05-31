/**
 * One-shot migration: copy all active rows from `provider_keys` table into
 * the `provider_keys` key of a Vercel Edge Config.
 *
 * Ciphertext is COPIED VERBATIM — the on-disk encryption format
 * (`encryptApiKey()` output) is the same in DB and Edge Config, so we don't
 * need to decrypt and re-encrypt. The same `ENCRYPTION_KEY` env var that
 * decrypts today will decrypt tomorrow after the cutover.
 *
 * USAGE
 *
 *   # 1. Provide credentials
 *   export DATABASE_URL="postgresql://...neon.tech/..."
 *   export ENCRYPTION_KEY="..."                # current self-managed AES key
 *   export VERCEL_API_TOKEN="..."              # team-scoped token, write perm
 *   export EDGE_CONFIG="https://edge-config.vercel.com/ecfg_.../?token=..."
 *                                              # destination — id parsed from URL
 *   export VERCEL_TEAM_ID="team_..."           # optional; only if EC is team-scoped
 *
 *   # 2. Dry-run (prints the JSON that would be written, no API call)
 *   pnpm --filter @playkit/db keys:migrate-to-edge-config -- --dry-run
 *
 *   # 3. Cutover
 *   pnpm --filter @playkit/db keys:migrate-to-edge-config
 *
 *   # 4. Verify (reads back via Edge Config endpoint)
 *   pnpm --filter @playkit/db keys:migrate-to-edge-config -- --verify
 *
 * IDEMPOTENT: uses `upsert`, so re-running overwrites the `provider_keys`
 * entry with whatever's currently in DB. If you've already started accepting
 * admin writes against Edge Config directly, DON'T re-run this script — it
 * would clobber those writes with stale DB data.
 */

import { eq } from "drizzle-orm"

// Print a banner BEFORE importing modules that touch ENV / open a Pool, so the
// user sees lifecycle progress instead of an opaque hang.
console.log("[migrate-keys] booting...")

import { db, pool } from "../src/drizzle"
import { provider_keys } from "../src/schema/schema"
import { decryptApiKey } from "../src/encryption"
import type { EncryptedProviderKeys, ProviderEntry } from "../src/provider-keys"

console.log("[migrate-keys] modules loaded.")

function requireEnv(name: string): string {
  const v = process.env[name]
  if (!v) {
    console.error(`Missing required env: ${name}`)
    process.exit(1)
  }
  return v
}

/** Parse `ecfg_…` out of the Vercel-auto-injected EDGE_CONFIG connection string. */
function parseConfigId(): string {
  const conn = requireEnv("EDGE_CONFIG")
  const m = conn.match(/\/(ecfg_[A-Za-z0-9]+)(?:\?|$)/)
  if (!m) {
    console.error(
      `EDGE_CONFIG is set but its shape isn't recognized: ${conn.slice(0, 40)}…`,
    )
    process.exit(1)
  }
  return m[1]
}

function envPresenceReport(names: string[]): void {
  const lines = names.map((n) =>
    `  ${n}: ${process.env[n] ? "set (" + process.env[n]!.slice(0, 12) + "…)" : "MISSING"}`,
  )
  console.log("[migrate-keys] env check:\n" + lines.join("\n"))
}

async function buildPayload(): Promise<EncryptedProviderKeys> {
  console.log("[migrate-keys] querying provider_keys WHERE is_active=true ...")
  const t0 = Date.now()
  const stallWarn = setTimeout(() => {
    console.warn(
      "[migrate-keys] DB query >15s — likely Neon compute waking from " +
        "scale-to-zero, or DATABASE_URL unreachable from this network.",
    )
  }, 15_000)
  const rows = await db
    .select({
      provider: provider_keys.provider,
      key_name: provider_keys.key_name,
      encrypted_api_key: provider_keys.encrypted_api_key,
    })
    .from(provider_keys)
    .where(eq(provider_keys.is_active, true))
  clearTimeout(stallWarn)
  console.log(`[migrate-keys] DB query OK in ${Date.now() - t0}ms (${rows.length} rows)`)

  // Sanity gate: try decrypting every ciphertext with the local ENCRYPTION_KEY.
  // If any fail, the local key disagrees with the one used to seed the DB —
  // writing to Edge Config now would produce runtime-undecryptable rows.
  // Plaintext is discarded immediately; we only verify decryption succeeds.
  console.log("[migrate-keys] verifying decryption with local ENCRYPTION_KEY...")
  const failures: string[] = []
  for (const row of rows) {
    try {
      const pt = await decryptApiKey(row.encrypted_api_key)
      // Light sanity on the decrypted value — empty or absurdly short means
      // either a stale row or the wrong key (which AES-GCM normally catches,
      // but defense in depth).
      if (!pt || pt.length < 8) {
        failures.push(
          `${row.provider}/${row.key_name}: decrypted but plaintext invalid (len=${pt?.length ?? 0})`,
        )
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      failures.push(`${row.provider}/${row.key_name}: ${msg}`)
    }
  }
  if (failures.length > 0) {
    console.error(
      `[migrate-keys] DECRYPTION FAILED for ${failures.length}/${rows.length} keys:`,
    )
    for (const f of failures) console.error(`  - ${f}`)
    console.error(
      "[migrate-keys] Local ENCRYPTION_KEY does not match the key used to " +
        "seed these rows. Use the SAME master key as prod. Aborting.",
    )
    process.exit(1)
  }
  console.log(`[migrate-keys] decryption check OK (${rows.length}/${rows.length})`)

  const grouped: EncryptedProviderKeys = {}
  for (const row of rows) {
    const entry: ProviderEntry =
      grouped[row.provider] ?? (grouped[row.provider] = { keys: [] })
    if (!entry.label) entry.label = `${row.provider} pool (migrated from DB)`
    entry.keys.push(row.encrypted_api_key)
  }
  return grouped
}

async function writeEdgeConfig(payload: EncryptedProviderKeys): Promise<void> {
  const id = parseConfigId()
  const token = requireEnv("VERCEL_API_TOKEN")
  const teamId = process.env.VERCEL_TEAM_ID
  const url = `https://api.vercel.com/v1/edge-config/${id}/items${
    teamId ? `?teamId=${teamId}` : ""
  }`

  const res = await fetch(url, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      items: [
        {
          operation: "upsert",
          key: "provider_keys",
          value: payload,
        },
      ],
    }),
  })
  const text = await res.text()
  if (!res.ok) {
    console.error(`Edge Config write failed (${res.status}):`, text)
    process.exit(1)
  }
  console.log(`Edge Config write OK: ${text}`)
}

async function verifyEdgeConfig(): Promise<void> {
  const id = parseConfigId()
  const token = requireEnv("VERCEL_API_TOKEN")
  const teamId = process.env.VERCEL_TEAM_ID
  const url = `https://api.vercel.com/v1/edge-config/${id}/items${
    teamId ? `?teamId=${teamId}` : ""
  }`

  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) {
    console.error(`Edge Config read failed (${res.status}):`, await res.text())
    process.exit(1)
  }
  const items = (await res.json()) as { key: string; value: unknown }[]
  const found = items.find((i) => i.key === "provider_keys")
  if (!found) {
    console.error("provider_keys NOT FOUND in Edge Config")
    process.exit(1)
  }
  const value = found.value as EncryptedProviderKeys
  console.log("Edge Config provider_keys keys:")
  for (const [provider, entry] of Object.entries(value)) {
    console.log(`  ${provider}: ${entry.keys.length} key(s), label=${entry.label ?? "<none>"}`)
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const dryRun = args.includes("--dry-run")
  const verify = args.includes("--verify")

  envPresenceReport([
    "DATABASE_URL",
    "ENCRYPTION_KEY",
    "VERCEL_API_TOKEN",
    "EDGE_CONFIG",
    "VERCEL_TEAM_ID",
  ])

  if (verify) {
    await verifyEdgeConfig()
    return
  }

  requireEnv("DATABASE_URL")
  requireEnv("ENCRYPTION_KEY") // not used by this script directly, but a typo here would break runtime
  const payload = await buildPayload()
  const providerCount = Object.keys(payload).length
  const keyCount = Object.values(payload).reduce((n, e) => n + e.keys.length, 0)
  console.log(`Built payload: ${providerCount} providers, ${keyCount} active keys`)
  console.log(JSON.stringify(payload, null, 2).slice(0, 2000) + "...")

  if (dryRun) {
    console.log("DRY RUN — not writing.")
    return
  }
  await writeEdgeConfig(payload)
}

main()
  .catch((err) => {
    console.error("Migration failed:", err)
    process.exit(1)
  })
  .finally(async () => {
    await pool.end().catch(() => {})
  })
