import "server-only"

import {
  getActiveTemplates,
  getDefaultModelMappings,
  getGamesByOwner,
  listFavorites,
  type PlatformModelTemplate,
} from "@playkit/db"
import { ALL_MODELS, modelNameToUuid } from "@playkit/db/model-catalog"
import type { Roles } from "@playkit/auth"
import type {
  ChannelSummary,
  ModelCapability,
  ModelRow,
  PlatformDefaultMap,
  StudioBootstrap,
} from "./_types"

/** Map DB row -> UI ModelRow.  Collapses model_type to our 4 capabilities. */
function toCapability(raw: string | null | undefined): ModelCapability {
  if (raw === "image") return "image"
  if (raw === "transcription") return "voice"
  if (raw === "3d") return "3d"
  return "text"
}

function mapTemplate(t: PlatformModelTemplate, groupIdByModel: Map<string, string>): ModelRow {
  return {
    id: t.id,
    modelName: t.model_name,
    modelGroupId:
      groupIdByModel.get(t.model_name) ??
      (t as { group_id?: string | null }).group_id ??
      null,
    provider: t.provider ?? "",
    modelType: toCapability(t.model_type),
    description: (t.model_description ?? null) || null,
    series: t.series ?? null,
    icon: t.icon ?? null,
    speed: (t as { speed?: number | null }).speed ?? null,
    isRecommended: Boolean(t.is_recommended),
    billingEnabled: Boolean(t.billing_enabled),
    billingMode: t.billing_mode ?? null,
    usdCostPerCall: Number(t.usd_cost_per_call ?? 0),
    inputCostUsdPerMtok: Number(t.input_cost_usd_per_mtok ?? 0),
    outputCostUsdPerMtok: Number(t.output_cost_usd_per_mtok ?? 0),
    contextWindow: (t as { context_window?: number | null }).context_window ?? null,
    maxOutputTokens: (t as { max_output_tokens?: number | null }).max_output_tokens ?? null,
    supportsReasoning: Boolean((t as { supports_reasoning?: boolean }).supports_reasoning),
    supportsToolCall: Boolean((t as { supports_tool_call?: boolean }).supports_tool_call),
    supportsStructuredOutput: Boolean(
      (t as { supports_structured_output?: boolean }).supports_structured_output,
    ),
    supportsImageInput: Boolean((t as { supports_image_input?: boolean }).supports_image_input),
    maxInputImages: (t as { max_input_images?: number | null }).max_input_images ?? null,
  }
}

export async function loadStudioBootstrap(params: {
  userId: string
  role: Roles
  searchChannelId: string | null
  searchModel: string | null
  searchCompare: boolean
}): Promise<StudioBootstrap> {
  // Run independent fetches in parallel.
  const [activeTemplates, defaultMappings, channels, favorites] = await Promise.all([
    getActiveTemplates(),
    getDefaultModelMappings(),
    getGamesByOwner(params.userId).catch(() => []),
    listFavorites(params.userId).catch(() => []),
  ])

  // Stage 5: model_name → group_id mapping comes from the catalog.
  // `modelNameToUuid(modelName)` is the deterministic group id projected by
  // routing-table; templates surfaced by getActiveTemplates() also carry it
  // in template.group_id, but we keep a separate lookup so the mapTemplate
  // contract (group id even when template.group_id is null) stays explicit.
  const groupIdByModel = new Map<string, string>()
  for (const m of ALL_MODELS) {
    groupIdByModel.set(m.modelName, modelNameToUuid(m.modelName))
  }

  const rawModels: ModelRow[] = activeTemplates.map((t) => mapTemplate(t, groupIdByModel))

  // De-duplicate by modelName (several templates can share a name — we pick the
  // recommended one first, then the newest).
  const bestByName = new Map<string, ModelRow>()
  for (const m of rawModels) {
    const existing = bestByName.get(m.modelName)
    if (!existing) {
      bestByName.set(m.modelName, m)
      continue
    }
    if (!existing.isRecommended && m.isRecommended) {
      bestByName.set(m.modelName, m)
    }
  }
  const models = Array.from(bestByName.values()).sort((a, b) => {
    if (a.isRecommended !== b.isRecommended) return a.isRecommended ? -1 : 1
    return a.modelName.localeCompare(b.modelName)
  })

  const platformDefaults: PlatformDefaultMap = {}
  for (const m of defaultMappings) {
    platformDefaults[m.virtualName] = m.templateName
  }

  // Resolve current Build scope.
  let currentChannelId: string | null = null
  if (params.searchChannelId && channels.some((g) => g.id === params.searchChannelId)) {
    currentChannelId = params.searchChannelId
  } else if (channels.length > 0) {
    currentChannelId = channels[0].id
  }

  const channelSummaries: ChannelSummary[] = channels.map((g) => ({
    id: g.id,
    name: g.name ?? g.id,
  }))

  return {
    viewerUserId: params.userId,
    viewerRole: params.role,
    channels: channelSummaries,
    currentChannelId,
    models,
    platformDefaults,
    favorites: favorites.map((f) => f.modelName),
    initialModel: params.searchModel ?? null,
    initialCompare: params.searchCompare,
  }
}
