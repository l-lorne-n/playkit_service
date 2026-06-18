/**
 * BYOK (Bring Your Own Key) — per-studio provider keys.
 *
 * A studio (games.owner_id; user_xxx OR org_xxx) may store its OWN encrypted key
 * for a first-party provider (google/openai/anthropic/...). When a request whose
 * game.owner_id has an active, non-expired key for a model's official binding
 * provider is served, the runtime uses the studio's key instead of our platform
 * pool. Keys live in Postgres (studio_provider_keys), AES-GCM encrypted — NOT in
 * Edge Config (that holds the platform pool).
 *
 * HOT PATH: most studios have NO BYOK, so getStudioProviderKey() must not hit
 * Postgres on every request. A Redis cache with a NEGATIVE sentinel ("no_key")
 * absorbs the no-BYOK majority; only a cache miss touches the DB. All lookups
 * FAIL-OPEN: any Redis/DB error returns null so the request silently falls back
 * to the platform pool — a broken BYOK lookup must never fail a chat.
 */

import { and, eq, sql as drizzleSql } from "drizzle-orm"
import { getRedis } from "@playkit/common/redis"
import { db } from "./drizzle"
import { studio_provider_keys } from "./schema/schema"
import { encryptApiKey, decryptApiKey } from "./encryption"

const TTL_SECONDS = 300 // positive + negative
const NEG = "no_key"
const keyOf = (ownerId: string, provider: string) => `byok:studio:${ownerId}:${provider}`

// Positive cache value: ciphertext + optional expiry (ms epoch) + exclusive flag,
// so an expired key is honored without waiting out the TTL.
interface CachedKey {
  ct: string
  exp: number | null
  ex?: boolean
}

/**
 * Outcome of resolving a studio's provider key.
 *
 * - `none`    — definitively no usable key applies → caller uses the platform pool.
 *               Also the FAIL-OPEN result when the lookup itself errored and we
 *               could not read any row (we cannot tell an exclusive owner apart
 *               from a no-BYOK owner, so we must not fail the no-BYOK majority).
 * - `key`     — a usable key; `exclusive` says whether to skip the platform pool.
 * - `blocked` — we have POSITIVE evidence an EXCLUSIVE key exists (row/cache read)
 *               but it is unusable (expired or won't decrypt). Fail-closed: the
 *               caller must NOT fall back to the platform pool.
 */
export type StudioKeyResolution =
  | { kind: "none" }
  | { kind: "key"; key: string; exclusive: boolean }
  | { kind: "blocked" }

async function decryptOrNull(ct: string): Promise<string | null> {
  try {
    return await decryptApiKey(ct)
  } catch (err) {
    console.error("[BYOK] decrypt failed:", err)
    return null
  }
}

/**
 * Resolve the studio's provider key. Cached in Redis. Lookup errors FAIL-OPEN to
 * `none` (a broken lookup must never fail the no-BYOK majority), but any state we
 * can positively read for an EXCLUSIVE key fails CLOSED to `blocked`.
 */
export async function getStudioProviderKey(
  ownerId: string,
  provider: string,
): Promise<StudioKeyResolution> {
  if (!ownerId || !provider) return { kind: "none" }
  const cacheKey = keyOf(ownerId, provider)
  const now = Date.now()

  // L1: Redis
  try {
    const cached = await getRedis().get(cacheKey)
    if (cached === NEG) return { kind: "none" }
    if (cached) {
      const parsed = JSON.parse(cached) as CachedKey
      const exclusive = parsed.ex === true
      if (parsed.exp !== null && parsed.exp <= now) {
        return exclusive ? { kind: "blocked" } : { kind: "none" } // expired
      }
      const key = await decryptOrNull(parsed.ct)
      if (key === null) return exclusive ? { kind: "blocked" } : { kind: "none" }
      return { kind: "key", key, exclusive }
    }
  } catch (err) {
    // Redis down or bad payload → fall through to DB; never throw on the hot path.
    console.error("[BYOK] cache read failed (fail-open):", err)
  }

  // L2: Postgres
  try {
    const rows = await db
      .select({
        ct: studio_provider_keys.encrypted_api_key,
        expires_at: studio_provider_keys.expires_at,
        exclusive: studio_provider_keys.exclusive,
      })
      .from(studio_provider_keys)
      .where(
        and(
          eq(studio_provider_keys.owner_id, ownerId),
          eq(studio_provider_keys.provider, provider),
          eq(studio_provider_keys.is_active, true),
        ),
      )
      .limit(1)

    const row = rows[0]
    if (!row) {
      await safeSet(cacheKey, NEG)
      return { kind: "none" }
    }
    const exclusive = row.exclusive === true
    const exp = row.expires_at ? new Date(row.expires_at).getTime() : null
    await safeSet(
      cacheKey,
      JSON.stringify({ ct: row.ct, exp, ex: exclusive } satisfies CachedKey),
    )
    if (exp !== null && exp <= now) {
      return exclusive ? { kind: "blocked" } : { kind: "none" } // expired
    }
    const key = await decryptOrNull(row.ct)
    if (key === null) return exclusive ? { kind: "blocked" } : { kind: "none" }
    return { kind: "key", key, exclusive }
  } catch (err) {
    // Total unknown: cannot read the row, so we cannot tell exclusive from no-BYOK.
    // Fail OPEN to protect the no-BYOK majority (documented residual for exclusive).
    console.error("[BYOK] db read failed (fail-open):", err)
    return { kind: "none" }
  }
}

async function safeSet(cacheKey: string, value: string): Promise<void> {
  try {
    await getRedis().set(cacheKey, value, "EX", TTL_SECONDS)
  } catch (err) {
    console.error("[BYOK] cache write failed (non-fatal):", err)
  }
}

/** Drop the cached entry so the next read repopulates. Call after any write. */
export async function invalidateStudioProviderKey(
  ownerId: string,
  provider: string,
): Promise<void> {
  try {
    await getRedis().del(keyOf(ownerId, provider))
  } catch (err) {
    console.error("[BYOK] invalidate failed (non-fatal):", err)
  }
}

// ---------------------------------------------------------------------------
// Write path (dashboard server actions). Not hot — clarity over micro-perf.
// ---------------------------------------------------------------------------

export interface StudioKeyRow {
  id: string
  provider: string
  is_active: boolean
  exclusive: boolean
  expires_at: string | null
  created_by: string
  created_at: string
  updated_at: string
}

/** List a studio's keys (no ciphertext — UI shows status only, never the key). */
export async function listStudioProviderKeys(ownerId: string): Promise<StudioKeyRow[]> {
  const rows = await db
    .select({
      id: studio_provider_keys.id,
      provider: studio_provider_keys.provider,
      is_active: studio_provider_keys.is_active,
      exclusive: studio_provider_keys.exclusive,
      expires_at: studio_provider_keys.expires_at,
      created_by: studio_provider_keys.created_by,
      created_at: studio_provider_keys.created_at,
      updated_at: studio_provider_keys.updated_at,
    })
    .from(studio_provider_keys)
    .where(eq(studio_provider_keys.owner_id, ownerId))
  return rows as StudioKeyRow[]
}

export interface SetStudioProviderKeyInput {
  ownerId: string
  provider: string
  plaintextKey: string
  createdBy: string
  expiresAt?: string | null
  /** true = this provider's models run ONLY on this key (no platform fallback). */
  exclusive?: boolean
}

/**
 * Set (add or rotate) a studio's active key for a provider. Encrypts, then
 * updates the existing active row in place or inserts a new one (the partial
 * unique on (owner, provider) WHERE is_active guarantees at most one active).
 * Invalidates the cache after commit.
 */
export async function setStudioProviderKey(input: SetStudioProviderKeyInput): Promise<void> {
  const ciphertext = await encryptApiKey(input.plaintextKey)
  const expiresAt = input.expiresAt ?? null
  const exclusive = input.exclusive ?? false

  const updated = await db
    .update(studio_provider_keys)
    .set({
      encrypted_api_key: ciphertext,
      expires_at: expiresAt,
      exclusive,
      created_by: input.createdBy,
      updated_at: drizzleSql`CURRENT_TIMESTAMP`,
    })
    .where(
      and(
        eq(studio_provider_keys.owner_id, input.ownerId),
        eq(studio_provider_keys.provider, input.provider),
        eq(studio_provider_keys.is_active, true),
      ),
    )
    .returning({ id: studio_provider_keys.id })

  if (updated.length === 0) {
    await db.insert(studio_provider_keys).values({
      owner_id: input.ownerId,
      provider: input.provider,
      encrypted_api_key: ciphertext,
      is_active: true,
      exclusive,
      expires_at: expiresAt,
      created_by: input.createdBy,
    })
  }

  await invalidateStudioProviderKey(input.ownerId, input.provider)
}

/** Disable (soft-remove) a studio's active key for a provider. */
export async function disableStudioProviderKey(
  ownerId: string,
  provider: string,
): Promise<void> {
  await db
    .update(studio_provider_keys)
    .set({ is_active: false, updated_at: drizzleSql`CURRENT_TIMESTAMP` })
    .where(
      and(
        eq(studio_provider_keys.owner_id, ownerId),
        eq(studio_provider_keys.provider, provider),
        eq(studio_provider_keys.is_active, true),
      ),
    )
  await invalidateStudioProviderKey(ownerId, provider)
}
