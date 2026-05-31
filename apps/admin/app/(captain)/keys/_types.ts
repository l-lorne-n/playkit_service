export type ProviderRow = {
  /** Provider id, e.g. "openai". Stable identity for table rows. */
  provider: string
  /** Optional human label. Displayed in the table; informational only. */
  label: string | null
  /** Number of keys currently in the pool for this provider. */
  keyCount: number
}

export type ProviderListResult = {
  rows: ProviderRow[]
  total: number
}

export type ProviderOption = {
  value: string
  label: string
}
