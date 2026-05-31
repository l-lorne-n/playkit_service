import "server-only"
import { listProviderMetadata } from "@playkit/db"
import { ALL_PROVIDERS } from "@playkit/db/model-catalog"
import { readProviderKeysItem } from "./_edge-config"
import type {
  ProviderKeyRow,
  ProviderListResult,
  ProviderOption,
  ProviderRow,
} from "./_types"

export async function listProviders(params: {
  search: string
}): Promise<ProviderListResult> {
  const [ecData, dbMeta] = await Promise.all([
    readProviderKeysItem(),
    listProviderMetadata(),
  ])

  // Union the two sources: a row exists if EITHER side knows the provider.
  // Drift cases:
  //   - EC has provider, DB doesn't → label null, key names "".
  //   - DB has provider, EC doesn't → keys: [] (admin can rebuild via add-key).
  const providers = new Set<string>([
    ...Object.keys(ecData),
    ...dbMeta.keys(),
  ])

  const query = params.search.trim().toLowerCase()
  const rows: ProviderRow[] = Array.from(providers)
    .map((provider) => {
      const ec = ecData[provider]
      const meta = dbMeta.get(provider)
      const keyCount = ec?.keys?.length ?? 0
      const keys: ProviderKeyRow[] = Array.from({ length: keyCount }, (_, i) => ({
        index: i,
        name: meta?.key_names[i] ?? "",
      }))
      return {
        provider,
        label: meta?.label ?? null,
        keys,
      }
    })
    .filter((r) => {
      if (!query) return true
      return (
        r.provider.toLowerCase().includes(query) ||
        (r.label ?? "").toLowerCase().includes(query) ||
        r.keys.some((k) => k.name.toLowerCase().includes(query))
      )
    })
    .sort((a, b) => a.provider.localeCompare(b.provider))

  return { rows, total: rows.length }
}

/**
 * Catalog-known providers (id + display name) for the create dialog dropdown.
 * The admin can also enter an arbitrary id — the catalog list is just a hint.
 */
export function listProviderOptions(): ProviderOption[] {
  return ALL_PROVIDERS.map((p) => ({ value: p.id, label: p.displayName }))
}
