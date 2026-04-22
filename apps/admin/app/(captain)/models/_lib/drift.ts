// Upstream snapshot of a models.dev model, stored on platform_model_templates.models_dev_snapshot.
// Only the fields we consider "syncable" to our schema appear here — we deliberately omit
// upstream-only data (e.g. cost.context_over_200k, cache_read, input_audio) that doesn't map.
export type ModelsDevSnapshot = {
  fetchedAt: string                         // ISO 8601
  providerId: string
  modelId: string
  data: {
    contextWindow: number | null
    maxOutputTokens: number | null
    inputCostPerMtok: number
    outputCostPerMtok: number
    supportsReasoning: boolean
    supportsToolCall: boolean
    supportsStructuredOutput: boolean
    family: string | null
    modalities: { input: string[]; output: string[] }
    // display-only metadata (never compared for drift)
    knowledge: string | null
    releaseDate: string | null
    lastUpdated: string | null
    attachment: boolean
    temperature: boolean
    openWeights: boolean
  }
}

// The subset of the local TemplateRow we need to compare.
// Kept as a structural type so callers can pass anything with these keys
// (avoids a cross-module type import and keeps this file self-contained).
export type DriftableTemplate = {
  contextWindow: number | null
  maxOutputTokens: number | null
  inputCostUsdPerMtok: number
  outputCostUsdPerMtok: number
  supportsReasoning: boolean
  supportsToolCall: boolean
  supportsStructuredOutput: boolean
  series?: string | null
  billingEnabled?: boolean
}

export type DriftField =
  | "contextWindow"
  | "maxOutputTokens"
  | "inputCostUsdPerMtok"
  | "outputCostUsdPerMtok"
  | "supportsReasoning"
  | "supportsToolCall"
  | "supportsStructuredOutput"
  | "series"

export type DriftReport = {
  count: number
  fields: DriftField[]
}

/**
 * Compute which syncable fields on `template` differ from the last `snapshot` pulled from models.dev.
 *
 * Rules:
 *  - If snapshot is null/undefined → no drift (template is "unanchored").
 *  - Cost fields only drift when billingEnabled is true OR undefined (matches form behavior where
 *    cost sync buttons are hidden when billing is off).
 *  - `series` compares against `snapshot.data.family` — the nearest upstream concept.
 *  - Strict equality throughout; cost numbers come from DB as `number` post-mapping.
 */
export function computeDrift(
  template: DriftableTemplate,
  snapshot: ModelsDevSnapshot | null | undefined
): DriftReport {
  if (!snapshot) return { count: 0, fields: [] }
  const s = snapshot.data
  const fields: DriftField[] = []

  if (template.contextWindow !== s.contextWindow) fields.push("contextWindow")
  if (template.maxOutputTokens !== s.maxOutputTokens) fields.push("maxOutputTokens")

  const billingOn = template.billingEnabled !== false
  if (billingOn) {
    if (template.inputCostUsdPerMtok !== s.inputCostPerMtok) fields.push("inputCostUsdPerMtok")
    if (template.outputCostUsdPerMtok !== s.outputCostPerMtok) fields.push("outputCostUsdPerMtok")
  }

  if (template.supportsReasoning !== s.supportsReasoning) fields.push("supportsReasoning")
  if (template.supportsToolCall !== s.supportsToolCall) fields.push("supportsToolCall")
  if (template.supportsStructuredOutput !== s.supportsStructuredOutput) fields.push("supportsStructuredOutput")

  if (s.family != null && (template.series ?? "") !== s.family) fields.push("series")

  return { count: fields.length, fields }
}

/**
 * Parse a models.dev snapshot from a JSONB column value. Returns null if the blob is missing
 * or doesn't look like a ModelsDevSnapshot.
 */
export function parseSnapshot(raw: unknown): ModelsDevSnapshot | null {
  if (!raw || typeof raw !== "object") return null
  const o = raw as Record<string, unknown>
  if (typeof o.fetchedAt !== "string" || typeof o.providerId !== "string" || typeof o.modelId !== "string") {
    return null
  }
  if (!o.data || typeof o.data !== "object") return null
  return raw as ModelsDevSnapshot
}
