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
  TemplateRow,
} from "./_types"

export async function loadModelsPage(): Promise<ModelsPageData> {
  const [groupsRaw, templatesRaw, keysRaw] = await Promise.all([
    getModelsWithProvidersForAdmin({ includeDeleted: false }),
    getPlatformModelTemplates(),
    getAllProviderKeys(),
  ])

  const groups: ModelGroupRow[] = groupsRaw.map((g) => ({
    groupId: g.group_id,
    modelName: g.model_name,
    modelType: g.model_type,
    description: g.description,
    icon: g.icon,
    isActive: g.is_visible,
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
  }))

  const templates: TemplateRow[] = templatesRaw.map((t) => ({
    id: String(t.id),
    modelName: String(t.model_name ?? ""),
    correspondingModelName: String(t.corresponding_model_name ?? ""),
    provider: String(t.provider ?? ""),
    baseUrl: (t.base_url as string | null | undefined) ?? null,
    modelType: t.model_type ?? null,
    groupId: (t as { group_id?: string | null }).group_id ?? null,
    isActive: Boolean(t.is_active),
    billingMode: t.billing_mode ?? null,
    billingEnabled: Boolean(t.billing_enabled),
    weight: Number((t as { weight?: number }).weight ?? 100),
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
  }))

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

  return { groups, templates, providers, keys }
}
