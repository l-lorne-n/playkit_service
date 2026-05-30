import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import {
  fetchModelsDevData,
  mapModelsDevModel,
  type ModelsDevData,
  type ModelsDevModel,
  type ModelsDevProvider,
} from "@playkit/db/models-dev"
import * as Sentry from "@sentry/nextjs"

// Upstream shape, fetch, and mapping are shared via @playkit/db/models-dev.
const mapModel = mapModelsDevModel
type MatchRef = { id: string; name: string; providerId: string; providerName: string }

// --- In-memory cache ------------------------------------------------------
let cachedData: { data: ModelsDevData; fetchedAt: number } | null = null
const CACHE_TTL_MS = 60 * 60 * 1000

async function getModelsDevData(): Promise<ModelsDevData> {
  if (cachedData && Date.now() - cachedData.fetchedAt < CACHE_TTL_MS) {
    return cachedData.data
  }
  const data = await fetchModelsDevData()
  cachedData = { data, fetchedAt: Date.now() }
  return data
}

// --- Helpers --------------------------------------------------------------
function toMatchRef(
  providerId: string,
  provider: ModelsDevProvider,
  model: ModelsDevModel
): MatchRef {
  return {
    id: model.id,
    name: model.name,
    providerId,
    providerName: provider.name,
  }
}

/**
 * GET /api/admin/models-dev/lookup
 *
 * Query params:
 *   - model=<name>                           fuzzy/exact search by model id or name
 *   - provider=<providerId>                  restrict search to one provider
 *   - providerId=<>&modelId=<>&pinned=1      O(1) direct lookup, bypass fuzzy matching
 *
 * Response (all fields always present):
 *   {
 *     found: boolean,
 *     model: MappedModel | null,     // legacy: mirror of primary
 *     matches: MatchRef[],           // exact matches only (or the single pinned entry)
 *     primary: MappedModel | null,   // null unless exact or pinned
 *     approximate: MatchRef[]        // substring-only, never promoted to primary
 *   }
 */
export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const modelName = searchParams.get("model")
    const providerFilter = searchParams.get("provider")
    const pinnedProviderId = searchParams.get("providerId")
    const pinnedModelId = searchParams.get("modelId")
    const pinned = searchParams.get("pinned") === "1"

    const isPinnedLookup = pinned && pinnedProviderId && pinnedModelId

    if (!isPinnedLookup && !modelName) {
      return NextResponse.json(
        { error: "model query parameter is required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    const allProviders = await getModelsDevData()

    // --- Pinned O(1) direct lookup ---------------------------------------
    if (isPinnedLookup) {
      const provider = allProviders[pinnedProviderId]
      const model = provider?.models?.[pinnedModelId]
      if (!provider || !model) {
        return NextResponse.json({
          found: false,
          model: null,
          matches: [],
          primary: null,
          approximate: [],
        })
      }
      const mapped = mapModel(pinnedProviderId, provider, model)
      const ref = toMatchRef(pinnedProviderId, provider, model)
      return NextResponse.json({
        found: true,
        model: mapped,
        matches: [ref],
        primary: mapped,
        approximate: [],
      })
    }

    // --- Fuzzy / exact search --------------------------------------------
    const query = (modelName ?? "").toLowerCase()

    const providersToSearch: Record<string, ModelsDevProvider | undefined> = providerFilter
      ? { [providerFilter]: allProviders[providerFilter] }
      : allProviders

    const exactMatches: Array<{
      providerId: string
      provider: ModelsDevProvider
      model: ModelsDevModel
    }> = []
    const substringMatches: Array<{
      providerId: string
      provider: ModelsDevProvider
      model: ModelsDevModel
    }> = []

    for (const [providerId, provider] of Object.entries(providersToSearch)) {
      if (!provider?.models) continue
      for (const [modelId, model] of Object.entries(provider.models)) {
        const idLc = modelId.toLowerCase()
        const nameLc = model.name?.toLowerCase() ?? ""
        if (idLc === query || nameLc === query) {
          exactMatches.push({ providerId, provider, model })
        } else if (idLc.includes(query) || nameLc.includes(query)) {
          substringMatches.push({ providerId, provider, model })
        }
      }
    }

    if (exactMatches.length > 0) {
      const first = exactMatches[0]!
      const primary = mapModel(first.providerId, first.provider, first.model)
      const matches = exactMatches
        .slice(0, 10)
        .map((m) => toMatchRef(m.providerId, m.provider, m.model))
      return NextResponse.json({
        found: true,
        model: primary,
        matches,
        primary,
        approximate: [],
      })
    }

    // No exact match: substrings go into `approximate`, never promoted.
    const approximate = substringMatches
      .slice(0, 10)
      .map((m) => toMatchRef(m.providerId, m.provider, m.model))
    return NextResponse.json({
      found: false,
      model: null,
      matches: [],
      primary: null,
      approximate,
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
