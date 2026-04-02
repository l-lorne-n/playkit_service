import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import * as Sentry from "@sentry/nextjs"

interface ModelsDevModel {
  id: string
  name: string
  family: string
  cost: { input: number; output: number }
  limit: { context: number; input?: number; output: number }
  modalities: { input: string[]; output: string[] }
  reasoning?: boolean
  tool_call?: boolean
  structured_output?: boolean
}

interface ModelsDevProvider {
  id: string
  name: string
  api: string
  models: Record<string, ModelsDevModel>
}

// In-memory cache
let cachedData: { data: Record<string, ModelsDevProvider>; fetchedAt: number } | null = null
const CACHE_TTL_MS = 60 * 60 * 1000

async function getModelsDevData(): Promise<Record<string, ModelsDevProvider>> {
  if (cachedData && Date.now() - cachedData.fetchedAt < CACHE_TTL_MS) {
    return cachedData.data
  }
  const res = await fetch("https://models.dev/api.json")
  if (!res.ok) throw new Error(`models.dev API error: ${res.status}`)
  const data = await res.json()
  cachedData = { data, fetchedAt: Date.now() }
  return data
}

/**
 * GET /api/admin/models-dev/lookup?model=gpt-4o&provider=302ai
 *
 * Looks up a model name in models.dev and returns its info.
 * If provider is specified, searches only that provider.
 * Otherwise searches all providers and returns the first match.
 */
export async function GET(request: NextRequest) {
  try {
    await requireRole(["maintainer", "administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const modelName = searchParams.get("model")
    const providerFilter = searchParams.get("provider")

    if (!modelName) {
      return NextResponse.json(
        { error: "model query parameter is required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    const allProviders = await getModelsDevData()
    const query = modelName.toLowerCase()

    // Search strategy: exact match first, then partial match
    const results: Array<{
      providerId: string
      providerName: string
      model: ModelsDevModel
    }> = []

    const providersToSearch = providerFilter
      ? { [providerFilter]: allProviders[providerFilter] }
      : allProviders

    for (const [providerId, provider] of Object.entries(providersToSearch)) {
      if (!provider?.models) continue
      for (const [modelId, model] of Object.entries(provider.models)) {
        if (modelId.toLowerCase() === query || model.name?.toLowerCase() === query) {
          results.push({ providerId, providerName: provider.name, model })
        }
      }
    }

    // If no exact match, try partial matching
    if (results.length === 0) {
      for (const [providerId, provider] of Object.entries(providersToSearch)) {
        if (!provider?.models) continue
        for (const [modelId, model] of Object.entries(provider.models)) {
          if (modelId.toLowerCase().includes(query) || model.name?.toLowerCase().includes(query)) {
            results.push({ providerId, providerName: provider.name, model })
          }
        }
      }
    }

    if (results.length === 0) {
      return NextResponse.json({ found: false, model: null, matches: [] })
    }

    // Return the first exact match and up to 10 total matches
    const primary = results[0]
    return NextResponse.json({
      found: true,
      model: {
        id: primary.model.id,
        name: primary.model.name,
        family: primary.model.family,
        providerId: primary.providerId,
        providerName: primary.providerName,
        inputCostPerMtok: primary.model.cost?.input ?? 0,
        outputCostPerMtok: primary.model.cost?.output ?? 0,
        contextWindow: primary.model.limit?.context ?? null,
        maxOutputTokens: primary.model.limit?.output ?? null,
        modalities: primary.model.modalities ?? { input: ["text"], output: ["text"] },
        supportsReasoning: primary.model.reasoning ?? false,
        supportsToolCall: primary.model.tool_call ?? false,
        supportsStructuredOutput: primary.model.structured_output ?? false,
      },
      matches: results.slice(0, 10).map((r) => ({
        id: r.model.id,
        name: r.model.name,
        providerId: r.providerId,
        providerName: r.providerName,
      })),
    })
  } catch (error) {
    console.error("[MODELS_DEV] Lookup failed:", error)
    Sentry.captureException(error, { tags: { operation: "models_dev_lookup" } })

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }

    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
