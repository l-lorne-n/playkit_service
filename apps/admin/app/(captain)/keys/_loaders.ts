import "server-only"
import { ALL_PROVIDERS } from "@playkit/db/model-catalog"
import { readProviderKeysItem } from "./_edge-config"
import type { ProviderListResult, ProviderOption, ProviderRow } from "./_types"

export async function listProviders(params: {
  search: string
}): Promise<ProviderListResult> {
  const data = await readProviderKeysItem()
  const query = params.search.trim().toLowerCase()

  const rows: ProviderRow[] = Object.entries(data)
    .map(([provider, entry]) => ({
      provider,
      label: entry.label ?? null,
      keyCount: entry.keys?.length ?? 0,
    }))
    .filter((r) => {
      if (!query) return true
      return (
        r.provider.toLowerCase().includes(query) ||
        (r.label ?? "").toLowerCase().includes(query)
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
