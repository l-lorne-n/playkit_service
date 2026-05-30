/**
 * Shared models.dev (https://models.dev/api.json) client + types.
 *
 * Single source of truth for the upstream shape, fetch, and mapping — consumed
 * by both the admin lookup route (apps/admin/.../models-dev/lookup/route.ts,
 * which adds its own 1h cache wrapper) and the build-time/author-time catalog
 * sync codegen (packages/db/scripts/sync-models-dev.ts).
 *
 * This module is dependency-light on purpose (only `fetch`): no Redis, no DB.
 * It must stay importable from a plain `tsx` script.
 */

// --- Upstream (models.dev/api.json) shape ---------------------------------
export interface ModelsDevCostTier {
  input: number
  output: number
  cache_read?: number
  cache_write?: number
}
export interface ModelsDevCost {
  input: number
  output: number
  reasoning?: number
  cache_read?: number
  cache_write?: number
  input_audio?: number
  output_audio?: number
  context_over_200k?: ModelsDevCostTier
}
export interface ModelsDevLimit {
  context: number
  output: number
  input?: number
}
export interface ModelsDevModel {
  id: string
  name: string
  family?: string
  modalities: { input: string[]; output: string[] }
  cost: ModelsDevCost
  limit: ModelsDevLimit
  attachment?: boolean
  reasoning?: boolean
  tool_call?: boolean
  temperature?: boolean
  structured_output?: boolean
  open_weights?: boolean
  knowledge?: string // "YYYY-MM"
  release_date?: string // "YYYY-MM-DD"
  last_updated?: string // "YYYY-MM-DD"
}
export interface ModelsDevProvider {
  id: string
  name: string
  api: string
  env: string[]
  npm: string
  doc: string
  models: Record<string, ModelsDevModel>
}

export type ModelsDevData = Record<string, ModelsDevProvider>

// --- Mapped (consumer-facing) shape ---------------------------------------
export interface MappedModelsDevModel {
  id: string
  name: string
  family: string | null
  providerId: string
  providerName: string
  // core syncable
  inputCostPerMtok: number
  outputCostPerMtok: number
  contextWindow: number | null
  maxOutputTokens: number | null
  supportsReasoning: boolean
  supportsToolCall: boolean
  supportsStructuredOutput: boolean
  modalities: { input: string[]; output: string[] }
  // display-only metadata
  attachment: boolean
  temperature: boolean
  openWeights: boolean
  knowledge: string | null
  releaseDate: string | null
  lastUpdated: string | null
}

const MODELS_DEV_API_URL = "https://models.dev/api.json"

/**
 * Bare fetch of the full models.dev database. No caching — callers that need
 * caching (e.g. the admin route) wrap this themselves.
 */
export async function fetchModelsDevData(): Promise<ModelsDevData> {
  const res = await fetch(MODELS_DEV_API_URL)
  if (!res.ok) throw new Error(`models.dev API error: ${res.status}`)
  return (await res.json()) as ModelsDevData
}

/** Map one upstream model into the flattened consumer shape. */
export function mapModelsDevModel(
  providerId: string,
  provider: ModelsDevProvider,
  model: ModelsDevModel,
): MappedModelsDevModel {
  return {
    id: model.id,
    name: model.name,
    family: model.family ?? null,
    providerId,
    providerName: provider.name,
    inputCostPerMtok: model.cost?.input ?? 0,
    outputCostPerMtok: model.cost?.output ?? 0,
    contextWindow: model.limit?.context ?? null,
    maxOutputTokens: model.limit?.output ?? null,
    supportsReasoning: model.reasoning ?? false,
    supportsToolCall: model.tool_call ?? false,
    supportsStructuredOutput: model.structured_output ?? false,
    modalities: model.modalities ?? { input: ["text"], output: ["text"] },
    attachment: model.attachment ?? false,
    temperature: model.temperature ?? false,
    openWeights: model.open_weights ?? false,
    knowledge: model.knowledge ?? null,
    releaseDate: model.release_date ?? null,
    lastUpdated: model.last_updated ?? null,
  }
}
