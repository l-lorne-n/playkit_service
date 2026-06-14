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

// Positive cache value: ciphertext + optional expiry (ms epoch), so an expired key
// is honored without waiting out the TTL.
interface CachedKey {
  ct: string
  exp: number | null
}

/**
 * Resolve the studio's plaintext provider key, or null if none applies (no key /
 * inactive / expired / any error). Cached in Redis; fail-open on every error.
 */
export async function getStudioProviderKey(
  ownerId: string,
  provider: string,
): Promise<string | null> {
  if (!ownerId || !provider) return null
  const cacheKey = keyOf(ownerId, provider)
  const now = Date.now()

  // L1: Redis
  try {
    const cached = await getRedis().get(cacheKey)
    if (cached === NEG) return null
    if (cached) {
      const parsed = JSON.parse(cached) as CachedKey
      if (parsed.exp !== null && parsed.exp <= now) return null // expired
      return await decryptApiKey(parsed.ct)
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
      return null
    }
    const exp = row.expires_at ? new Date(row.expires_at).getTime() : null
    await safeSet(cacheKey, JSON.stringify({ ct: row.ct, exp } satisfies CachedKey))
    if (exp !== null && exp <= now) return null // expired
    return await decryptApiKey(row.ct)
  } catch (err) {
    console.error("[BYOK] db read failed (fail-open):", err)
    return null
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

  const updated = await db
    .update(studio_provider_keys)
    .set({
      encrypted_api_key: ciphertext,
      expires_at: expiresAt,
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
