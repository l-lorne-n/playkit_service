import "server-only"
import {
  getAllProviderKeys,
  getModelsWithProvidersForAdmin,
  getPlatformModelTemplates,
} from "@playkit/db"
import { PREDEFINED_PROVIDERS } from "@/lib/provider-definitions"
import type {
  KeyMeta,
  ModelGroupRow,
  ModelsPageData,
  ProviderInfoRow,
  ProviderMeta,
  SizeValidationMode,
  TemplateRow,
} from "./_types"

const VALID_SIZE_MODES = new Set(["free", "max", "multiplier", "enum", "aspectRatio"])

function toSizeValidationMode(v: string | null | undefined): SizeValidationMode | null {
  if (v && VALID_SIZE_MODES.has(v)) return v as SizeValidationMode
  return null
}

export async function loadModelsPage(): Promise<ModelsPageData> {
  const [groupsRaw, templatesRaw, keysRaw] = await Promise.all([
    getModelsWithProvidersForAdmin({ includeDeleted: true }),
    getPlatformModelTemplates(),
    getAllProviderKeys(),
  ])

  const allGroups: ModelGroupRow[] = groupsRaw.map((g) => ({
    groupId: g.group_id,
    modelName: g.model_name,
    modelType: g.model_type,
    description: g.description,
    icon: g.icon,
    isActive: g.deleted_at == null,
    isVisible: g.is_visible,
    enableFailover: g.enable_failover,
    maxFailoverAttempts: g.max_failover_attempts,
    failoverDelayMs: g.failover_delay_ms,
    providerCount: g.provider_count,
    healthyCount: g.healthy_count,
    unhealthyCount: g.unhealthy_count,
    totalWeight: g.total_weight,
    providers: (g.providers || []).map(
      (p): ProviderInfoRow => ({
        id: p.id,
        provider: p.provider,
        correspondingModelName: p.corresponding_model_name,
        baseUrl: p.base_url,
        weight: p.weight,
        isActive: p.is_active,
      }),
    ),
    deletedAt: g.deleted_at,
    createdAt: g.created_at,
    updatedAt: g.updated_at,
    supportsImageInput: g.supports_image_input ?? false,
    maxInputImages: g.max_input_images ?? null,
    supportsAudioInput: g.supports_audio_input ?? false,
    maxInputAudios: g.max_input_audios ?? null,
    sizeValidationMode: toSizeValidationMode(g.size_validation_mode),
    sizeValidationMaxWidth: g.size_validation_max_width ?? null,
    sizeValidationMaxHeight: g.size_validation_max_height ?? null,
    sizeValidationMultiplier: g.size_validation_multiplier ?? null,
    sizeValidationEnum: g.size_validation_enum ?? null,
    sizeAspectRatioMap: g.size_aspect_ratio_map ?? null,
    requiresUnlock: false,
    unlockPriceUsd: null,
    fallbackTemplateId: null,
  }))

  const activatedGroups = allGroups.filter((g) => g.deletedAt == null)
  const deactivatedGroups = allGroups.filter((g) => g.deletedAt != null)

  const allTemplates: TemplateRow[] = templatesRaw.map((t) => {
    const raw = t as Record<string, unknown>
    return {
      id: String(t.id),
      modelName: String(t.model_name ?? ""),
      correspondingModelName: String(t.corresponding_model_name ?? ""),
      provider: String(t.provider ?? ""),
      baseUrl: (t.base_url as string | null | undefined) ?? null,
      modelType: t.model_type ?? null,
      groupId: (raw.group_id as string | null) ?? null,
      isActive: Boolean(t.is_active),
      billingMode: t.billing_mode ?? null,
      billingEnabled: Boolean(t.billing_enabled),
      weight: Number(raw.weight ?? 100),
      icon: t.icon ?? null,
      series: t.series ?? null,
      keyType: (t.key_reference ? "reference" : "direct") as "direct" | "reference",
      keyReference: t.key_reference ?? null,
      modelDescription: t.model_description ?? null,
      usdCostPerCall: Number(t.usd_cost_per_call ?? 0),
      inputCostUsdPerMtok: Number(t.input_cost_usd_per_mtok ?? 0),
      outputCostUsdPerMtok: Number(t.output_cost_usd_per_mtok ?? 0),
      createdAt: t.created_at ?? null,
      updatedAt: t.updated_at ?? null,
      contextWindow: (raw.context_window as number | null) ?? null,
      maxOutputTokens: (raw.max_output_tokens as number | null) ?? null,
      supportsReasoning: Boolean(raw.supports_reasoning),
      supportsToolCall: Boolean(raw.supports_tool_call),
      supportsStructuredOutput: Boolean(raw.supports_structured_output),
      isMultimodalTextModel: Boolean(raw.is_multimodal_text_model),
      isRecommended: Boolean(raw.is_recommended),
      speed: (raw.speed as number | null) ?? null,
    }
  })

  const standaloneTemplates = allTemplates.filter((t) => t.groupId == null)

  const providers: ProviderMeta[] = Object.entries(PREDEFINED_PROVIDERS).map(
    ([key, p]) => ({
      key,
      name: p.name,
      supportedModelTypes: p.supportedModelTypes,
      baseUrl: p.baseUrl,
      native: p.native,
    }),
  )

  const keys: KeyMeta[] = keysRaw
    .filter((k) => k.is_active !== false)
    .map((k) => ({
      id: k.id,
      provider: k.provider,
      keyName: k.key_name,
      isActive: k.is_active ?? true,
    }))

  return { activatedGroups, deactivatedGroups, standaloneTemplates, allTemplates, providers, keys }
}
