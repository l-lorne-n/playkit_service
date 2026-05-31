/**
 * Provider key pool loaded from Vercel Edge Config.
 *
 * Shape stored in Edge Config under key `provider_keys`:
 *   {
 *     openai: { label?: "OpenAI prod", keys: ["<ciphertext>", "<ciphertext>"] },
 *     anthropic: { label?: "...", keys: ["<ciphertext>"] },
 *     ...
 *   }
 *
 * Each ciphertext is `encryptApiKey()` output (base64 of salt|iv|ct, AES-GCM
 * 256 / PBKDF2-100k via Web Crypto). Edge Config sees only ciphertext — admin
 * Vercel Dashboard access alone does not reveal plaintext. Plaintext only
 * materializes inside this module's in-memory cache, scoped to a serverless
 * function instance.
 *
 * Local dev fallback: `PROVIDER_KEYS_JSON` env var holding PLAINTEXT JSON of
 * the same shape (no encryption needed locally — your local .env is already
 * the secret store).
 *
 * Health tracking is intentionally absent. A failed key (401 / 429 / 5xx) is
 * marked in `skipKeys` and ignored for 30s. Process-local, no persistence —
 * if the lambda instance dies, the skip set vanishes; the next instance just
 * round-robins again. We trade per-key error-rate analytics for radical
 * simplicity.
 */

import { get } from "@vercel/edge-config"
import { decryptApiKey } from "./encryption"

export type ProviderEntry = {
  label?: string
  /** Ciphertext from `encryptApiKey()` when read from Edge Config. */
  keys: string[]
}
export type EncryptedProviderKeys = Record<string, ProviderEntry>

export type DecryptedProviderEntry = { label?: string; keys: string[] }
export type DecryptedProviderKeys = Record<string, DecryptedProviderEntry>

const EDGE_CONFIG_KEY = "provider_keys"
const CACHE_TTL_MS = 5_000
const SKIP_TTL_MS = 30_000

let cache: { data: DecryptedProviderKeys; expiresAt: number } | null = null
let inflight: Promise<DecryptedProviderKeys> | null = null

/**
 * Read provider key pool, decrypted and ready to use.
 *
 * Single-flight: concurrent callers during a cache miss share one load.
 * 5s in-memory cache absorbs request bursts within an instance.
 */
export async function loadProviderKeys(): Promise<DecryptedProviderKeys> {
  if (cache && cache.expiresAt > Date.now()) return cache.data
  if (inflight) return inflight

  inflight = loadFresh()
    .then((data) => {
      cache = { data, expiresAt: Date.now() + CACHE_TTL_MS }
      return data
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}

async function loadFresh(): Promise<DecryptedProviderKeys> {
  // Local dev shortcut: plaintext JSON in env var.
  if (process.env.PROVIDER_KEYS_JSON) {
    try {
      return JSON.parse(process.env.PROVIDER_KEYS_JSON) as DecryptedProviderKeys
    } catch (err) {
      console.error("[provider-keys] PROVIDER_KEYS_JSON parse failed:", err)
      return {}
    }
  }

  let raw: EncryptedProviderKeys | undefined
  try {
    raw = await get<EncryptedProviderKeys>(EDGE_CONFIG_KEY)
  } catch (err) {
    console.error("[provider-keys] Edge Config read failed:", err)
    return {}
  }
  if (!raw) return {}

  const out: DecryptedProviderKeys = {}
  for (const [provider, entry] of Object.entries(raw)) {
    const keys: string[] = []
    for (const ct of entry.keys ?? []) {
      try {
        keys.push(await decryptApiKey(ct))
      } catch (err) {
        console.error(
          `[provider-keys] decrypt failed for provider=${provider} (skipping one key):`,
          err,
        )
      }
    }
    out[provider] = { label: entry.label, keys }
  }
  return out
}

// ============================================================================
// Skip set — soft circuit-breaker for keys that recently failed
// ============================================================================

const skipKeys = new Map<string, number>() // plaintext key → expires-at ms

/**
 * Pick a usable key for the given provider. Skips keys recently marked failed.
 * Returns null when no usable keys remain.
 */
export function pickProviderKey(
  provider: string,
  pool: DecryptedProviderKeys,
): string | null {
  const all = pool[provider]?.keys ?? []
  if (all.length === 0) return null
  const now = Date.now()
  const usable: string[] = []
  for (const k of all) {
    const skipUntil = skipKeys.get(k)
    if (!skipUntil || skipUntil <= now) usable.push(k)
  }
  if (usable.length === 0) {
    // All keys are in skip set — try anyway with the least-recently-skipped.
    // Better to attempt a possibly-bad key than fail the request outright.
    const sorted = [...all].sort(
      (a, b) => (skipKeys.get(a) ?? 0) - (skipKeys.get(b) ?? 0),
    )
    return sorted[0]
  }
  return usable[Math.floor(Math.random() * usable.length)]
}

/** Mark a key as failed; it will be skipped for `ttlMs` (default 30s). */
export function markProviderKeyFailed(key: string, ttlMs = SKIP_TTL_MS): void {
  skipKeys.set(key, Date.now() + ttlMs)
}

/** Invalidate the in-memory pool cache (e.g. after admin writes Edge Config). */
export function invalidateProviderKeyCache(): void {
  cache = null
}
