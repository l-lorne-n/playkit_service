/**
 * Per-key row inside an expanded provider. Index matches the position in
 * the Edge Config `keys[]` ciphertext array; name comes from the DB
 * `provider_metadata.key_names` jsonb.
 */
export type ProviderKeyRow = {
  index: number
  /** Name from DB; "" when no metadata exists (drift). */
  name: string
}

export type ProviderRow = {
  /** Provider id, e.g. "openai". Stable identity for table rows. */
  provider: string
  /** Label from DB (provider_metadata.label). */
  label: string | null
  /** Aligned with Edge Config keys[]: same length, same order. */
  keys: ProviderKeyRow[]
}

export type ProviderListResult = {
  rows: ProviderRow[]
  total: number
}

export type ProviderOption = {
  value: string
  label: string
}
