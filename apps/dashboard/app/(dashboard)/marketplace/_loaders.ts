import "server-only"

import {
  getRecommendedTemplates,
  getDefaultModelMappings,
} from "@playkit/db"

import type { MarketplaceModel, DefaultModelLite } from "./_types"

const ALLOWED_BILLING_MODES = new Set(["token", "call", "hybrid"])
const ALLOWED_MODEL_TYPES = new Set([
  "text",
  "image",
  "transcription",
  "3d",
])

function toNumber(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0
  if (typeof v === "string") {
    const n = Number.parseFloat(v)
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

export type MarketplaceView = {
  models: MarketplaceModel[]
  defaults: DefaultModelLite[]
}

/**
 * Load the account-level marketplace view.
 *
 * Source of truth: `getRecommendedTemplates()` returns the public projection
 * of platform model templates (no provider / base_url). We also fetch the
 * default-model mappings so the grid can flag "default for capability X".
 *
 * NO unlock state, NO purchase flow — that concept was dropped in migration
 * 0013 (see schema.ts comment around line 1388).
 */
export async function loadMarketplaceView(): Promise<MarketplaceView> {
  const [recommended, defaults] = await Promise.all([
    getRecommendedTemplates().catch((err) => {
      console.error("[marketplace] failed to load recommended templates", err)
      return [] as Awaited<ReturnType<typeof getRecommendedTemplates>>
    }),
    getDefaultModelMappings().catch((err) => {
      console.error("[marketplace] failed to load default mappings", err)
      return [] as Awaited<ReturnType<typeof getDefaultModelMappings>>
    }),
  ])

  const models: MarketplaceModel[] = recommended
    .filter((t) => t.is_active !== false && t.model_name)
    .map((t) => {
      const rawType = (t.model_type ?? "other").toLowerCase()
      const modelType = (ALLOWED_MODEL_TYPES.has(rawType)
        ? rawType
        : "other") as MarketplaceModel["modelType"]
      const rawBilling = (t.billing_mode ?? "token").toLowerCase()
      const billingMode = (ALLOWED_BILLING_MODES.has(rawBilling)
        ? rawBilling
        : "other") as MarketplaceModel["billingMode"]
      return {
        id: t.id ?? t.model_name!,
        modelName: t.model_name!,
        modelType,
        description: t.model_description ?? null,
        series: t.series ?? null,
        icon: t.icon ?? null,
        speed: typeof t.speed === "number" ? t.speed : null,
        billingMode,
        usdPerCall: toNumber(t.usd_cost_per_call),
        inputUsdPerMtok: toNumber(t.input_cost_usd_per_mtok),
        outputUsdPerMtok: toNumber(t.output_cost_usd_per_mtok),
        isRecommended: t.is_recommended === true,
      }
    })

  const defaultsLite: DefaultModelLite[] = defaults.map((d) => ({
    modelName: d.templateName,
    virtualName: d.virtualName ?? null,
    modelType: d.template?.model_type ?? null,
  }))

  // Sort: defaults first, then by model name.
  const defaultNames = new Set(defaultsLite.map((d) => d.modelName))
  models.sort((a, b) => {
    const aDef = defaultNames.has(a.modelName) ? 0 : 1
    const bDef = defaultNames.has(b.modelName) ? 0 : 1
    if (aDef !== bDef) return aDef - bDef
    return a.modelName.localeCompare(b.modelName)
  })

  return { models, defaults: defaultsLite }
}
