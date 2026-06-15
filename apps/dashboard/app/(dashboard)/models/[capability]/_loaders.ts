import "server-only"

import {
  getActiveTemplates,
  getDefaultModelMappings,
  getGamesByMember,
  getGamesByOwner,
  listFavorites,
  type PlatformModelTemplate,
} from "@playkit/db"
import {
  ALL_MODELS,
  DEFAULT_MODEL_DESCRIPTIONS,
  modelNameToUuid,
} from "@playkit/db/model-catalog"
import type { Roles } from "@playkit/auth"
import type {
  ChannelSummary,
  ModelCapability,
  ModelRow,
  PlatformDefaultMap,
  StudioBootstrap,
} from "./_types"

/** Map DB row → UI ModelRow.  Collapses model_type to our 5 capabilities. */
function toCapability(raw: string | null | undefined): ModelCapability {
  if (raw === "image") return "image"
  // STT is stored as `transcription` (a public contract); TTS is `tts`.
  if (raw === "transcription") return "stt"
  if (raw === "tts") return "tts"
  if (raw === "3d") return "3d"
  return "text"
}

function mapTemplate(
  t: PlatformModelTemplate,
  groupIdByModel: Map<string, string>,
): ModelRow {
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
    supportsSubtitle: Boolean((t as { supports_subtitle?: boolean }).supports_subtitle),
    supportsSubtitleGranularity:
      (t as { supports_subtitle_granularity?: string[] | null }).supports_subtitle_granularity ?? null,
    isDefault: false,
    defaultTarget: null,
  }
}

function normalizeCapability(raw: string | null | undefined): ModelCapability {
  if (raw === "image" || raw === "stt" || raw === "tts" || raw === "3d") return raw
  // Legacy `voice` capability folded into STT.
  if (raw === "voice") return "stt"
  return "text"
}

export async function loadStudioBootstrap(params: {
  userId: string
  ownerId: string
  orgRole: string | null
  isOrganization: boolean
  role: Roles
  currentTitleId: string
  currentChannelId: string
  searchModel: string | null
  searchCapability: string | null
}): Promise<StudioBootstrap> {
  const [activeTemplates, defaultMappings, channels, favorites] = await Promise.all([
    getActiveTemplates(),
    getDefaultModelMappings(),
    // Channels follow the active workspace but respect per-game membership for
    // non-admin org members; favorites remain per-user.
    (params.isOrganization && params.orgRole !== "org:admin"
      ? getGamesByMember(params.userId, params.ownerId)
      : getGamesByOwner(params.ownerId)
    ).catch(() => []),
    listFavorites(params.userId).catch(() => []),
  ])

  // model_name → group_id mapping comes from the catalog.
  const groupIdByModel = new Map<string, string>()
  for (const m of ALL_MODELS) {
    groupIdByModel.set(m.modelName, modelNameToUuid(m.modelName))
  }

  const rawModels: ModelRow[] = activeTemplates.map((t) =>
    mapTemplate(t, groupIdByModel),
  )

  // De-duplicate by modelName (several templates can share a name — we pick
  // the recommended one first, then the newest).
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
  // Inject synthetic rows for SDK-facing default aliases (default-chat, …)
  // so they're visible in the capability lists and clickable into playground.
  // The backing template provides pricing / capability metadata; modelName is
  // the virtual id so requests route through DEFAULT_MODELS in routing-table.
  const defaultRows: ModelRow[] = defaultMappings.map((m) => {
    const base = mapTemplate(m.template, groupIdByModel)
    // Use the curated description for the virtual id; backing template's own
    // marketing copy is irrelevant for "PlayKit picked this for you" framing.
    const desc = DEFAULT_MODEL_DESCRIPTIONS[m.virtualName]
    return {
      ...base,
      id: `default:${m.virtualName}`,
      modelName: m.virtualName,
      modelGroupId: null,
      description: desc ? JSON.stringify(desc) : base.description,
      isDefault: true,
      defaultTarget: m.templateName,
    }
  })

  const models = [...defaultRows, ...Array.from(bestByName.values())].sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1
    if (a.isRecommended !== b.isRecommended) return a.isRecommended ? -1 : 1
    return a.modelName.localeCompare(b.modelName)
  })

  const platformDefaults: PlatformDefaultMap = {}
  for (const m of defaultMappings) {
    platformDefaults[m.virtualName] = m.templateName
  }

  const channelSummaries: ChannelSummary[] = channels.map((g) => ({
    id: g.id,
    name: g.name ?? g.id,
  }))

  return {
    viewerUserId: params.userId,
    viewerRole: params.role,
    channels: channelSummaries,
    currentTitleId: params.currentTitleId,
    currentChannelId: params.currentChannelId,
    models,
    platformDefaults,
    favorites: favorites.map((f) => f.modelName),
    initialModel: params.searchModel ?? null,
    initialCapability: normalizeCapability(params.searchCapability),
  }
}
