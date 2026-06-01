/**
 * CRUD for `provider_metadata` — the DB-side companion to the Edge Config
 * `provider_keys` item. See migration 0017 for the table's purpose.
 *
 * Naming model:
 *   - `provider_id`       Matches the key in Edge Config provider_keys (e.g. "openai").
 *   - `label`             Human-readable name for the provider as a whole.
 *   - `key_names[i]`      Human-readable name for ciphertext at Edge Config keys[i].
 *
 * The two stores aren't atomic. Callers should apply Edge Config first
 * (write-only side of the operation), then mirror into DB — that way an EC
 * failure aborts cleanly and a DB failure only degrades the UI label to
 * "Unnamed" without stranding ciphertext.
 */

import { eq, sql } from "drizzle-orm"
import { db } from "../drizzle"
import { provider_metadata } from "../schema/schema"

export type ProviderMetadata = {
  provider_id: string
  label: string | null
  key_names: string[]
}

function asMetadata(row: {
  provider_id: string
  label: string | null
  key_names: unknown
}): ProviderMetadata {
  return {
    provider_id: row.provider_id,
    label: row.label,
    key_names: Array.isArray(row.key_names)
      ? (row.key_names as unknown[]).map((v) => (typeof v === "string" ? v : ""))
      : [],
  }
}

/** All rows, keyed by provider_id, for admin list loaders. */
export async function listProviderMetadata(): Promise<Map<string, ProviderMetadata>> {
  const rows = await db.select().from(provider_metadata)
  const out = new Map<string, ProviderMetadata>()
  for (const row of rows) out.set(row.provider_id, asMetadata(row))
  return out
}

export async function getProviderMetadata(
  providerId: string,
): Promise<ProviderMetadata | null> {
  const rows = await db
    .select()
    .from(provider_metadata)
    .where(eq(provider_metadata.provider_id, providerId))
  return rows[0] ? asMetadata(rows[0]) : null
}

/** Create row (idempotent — re-insert with new label/names is allowed via upsert). */
export async function createProviderMetadata(params: {
  providerId: string
  label: string | null
  initialKeyName: string
}): Promise<void> {
  await db
    .insert(provider_metadata)
    .values({
      provider_id: params.providerId,
      label: params.label,
      key_names: [params.initialKeyName],
    })
    .onConflictDoUpdate({
      target: provider_metadata.provider_id,
      set: {
        label: params.label,
        key_names: [params.initialKeyName],
        updated_at: sql`NOW()`,
      },
    })
}

export async function setProviderLabel(
  providerId: string,
  label: string | null,
): Promise<void> {
  await db
    .insert(provider_metadata)
    .values({ provider_id: providerId, label, key_names: [] })
    .onConflictDoUpdate({
      target: provider_metadata.provider_id,
      set: { label, updated_at: sql`NOW()` },
    })
}

/** Append a name to key_names[]; returns the new length. */
export async function appendKeyName(
  providerId: string,
  name: string,
): Promise<number> {
  const existing = await getProviderMetadata(providerId)
  const nextNames = [...(existing?.key_names ?? []), name]
  await db
    .insert(provider_metadata)
    .values({
      provider_id: providerId,
      label: existing?.label ?? null,
      key_names: nextNames,
    })
    .onConflictDoUpdate({
      target: provider_metadata.provider_id,
      set: { key_names: nextNames, updated_at: sql`NOW()` },
    })
  return nextNames.length
}

/** Splice key_names at index (no-op if index out of range). */
export async function removeKeyNameAt(
  providerId: string,
  index: number,
): Promise<void> {
  const existing = await getProviderMetadata(providerId)
  if (!existing) return
  if (index < 0 || index >= existing.key_names.length) return
  const next = existing.key_names.filter((_, i) => i !== index)
  await db
    .update(provider_metadata)
    .set({ key_names: next, updated_at: sql`NOW()` })
    .where(eq(provider_metadata.provider_id, providerId))
}

/**
 * Set key_names[index]. Upserts the row and pads key_names up to `index` so the
 * rename persists even when the provider has no metadata row yet, or key_names
 * has drifted shorter than the Edge Config keys[] — e.g. a legacy provider with
 * no row, or a row created label-first (setProviderLabel inserts key_names: []).
 * Without the upsert/pad this silently no-ops and the new name is never stored.
 */
export async function setKeyNameAt(
  providerId: string,
  index: number,
  name: string,
): Promise<void> {
  if (index < 0) return
  const existing = await getProviderMetadata(providerId)
  const next = [...(existing?.key_names ?? [])]
  while (next.length <= index) next.push("")
  next[index] = name
  await db
    .insert(provider_metadata)
    .values({
      provider_id: providerId,
      label: existing?.label ?? null,
      key_names: next,
    })
    .onConflictDoUpdate({
      target: provider_metadata.provider_id,
      set: { key_names: next, updated_at: sql`NOW()` },
    })
}

export async function deleteProviderMetadata(providerId: string): Promise<void> {
  await db
    .delete(provider_metadata)
    .where(eq(provider_metadata.provider_id, providerId))
}
