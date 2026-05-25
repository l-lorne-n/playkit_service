// 平台模型模板相关功能
import { eq, and, or, desc, isNull, sql as drizzleSql } from "drizzle-orm"
import { db } from "../drizzle"
import { platform_model_templates, model_provider_groups } from "../schema/schema"
import { generateApiKeyPlaceholder } from "./utils"
import { PlatformModelTemplate } from "../types"
import { encryptApiKey, decryptApiKey } from "../encryption"
import { createAdminAction } from "./admin"
import { resolveKeyReference, validateKeyReference } from "./key-vault"
import { resolveModelWithLoopDetection } from "./model-reroutes"
import { toNumericString, NUMERIC_PRECISION } from "../schema/custom-types"
import { invalidateGroupCache } from "./model-groups"
import {
  getRoutingTable,
  resolveReroute as rtResolveReroute,
  getRouteForModel as rtGetRouteForModel,
  getSingleTemplate as rtGetSingleTemplate,
  getDecryptedKey as rtGetDecryptedKey,
} from "../routing-table"
import * as Sentry from "@sentry/nextjs"

/**
 * Collect every active template currently held by the routing table.
 *
 * Routing-table holds active+non-deleted templates split into:
 *   - templatesMap (group_id → templates[])
 *   - singleTemplateMap (model_name → template)
 *
 * Callers expect a flat list across both buckets.
 */
function collectAllActiveTemplates(
  table: NonNullable<Awaited<ReturnType<typeof getRoutingTable>>>,
): PlatformModelTemplate[] {
  const out: PlatformModelTemplate[] = []
  for (const list of table.templatesMap.values()) {
    for (const t of list) {
      out.push(t)
    }
  }
  for (const t of table.singleTemplateMap.values()) {
    out.push(t)
  }
  return out
}

/**
 * Numeric coercion shared by all routing-table-sourced read paths so legacy
 * callers continue to see `Number(...)` price fields, never the drizzle
 * `numeric → string` representation.
 */
function normalizePriceFields<T extends PlatformModelTemplate>(t: T): T {
  return {
    ...t,
    usd_cost_per_call: Number(t.usd_cost_per_call ?? 0),
    input_cost_usd_per_mtok: Number(t.input_cost_usd_per_mtok ?? 0),
    output_cost_usd_per_mtok: Number(t.output_cost_usd_per_mtok ?? 0),
  }
}

/**
 * 根据模型名称获取激活的平台模板
 * 支持模型重路由
 *
 * Data source: routing-table (in-memory L1, Redis L2, DB L3). When the routing
 * table is unavailable (all layers failed), falls back to a direct DB query so
 * the runtime hot path stays available — this mirrors the legacy behavior.
 */
export async function getActiveTemplateByModel(
  modelName: string
): Promise<PlatformModelTemplate | null> {
  try {
    const table = await getRoutingTable()

    // --- Fast path: routing table available ---
    if (table) {
      // 1. Reroute via pre-expanded chain (memory Map)
      const finalModelName = rtResolveReroute(table, modelName)

      // 2. Group lookup → pick first active template, else single-template fallback
      const route = rtGetRouteForModel(table, finalModelName)
      let picked: PlatformModelTemplate | null = null
      if (route) {
        picked = route.templates.find((t) => t.is_active) ?? null
      }
      if (!picked) {
        picked = rtGetSingleTemplate(table, finalModelName)
      }

      if (!picked) {
        console.warn(`[TEMPLATE] No active template found for model: ${finalModelName}`)
        return null
      }

      // 3. Resolve API key. Routing-table pre-decrypts exact key refs; pool
      //    refs ("provider:*") still need per-call resolution via key-vault
      //    (failover-wrapper takes over there).
      const template = normalizePriceFields(picked)
      const keyRef = template.key_reference ?? ""
      const isPool = keyRef.endsWith(":*")

      if (keyRef) {
        if (isPool) {
          const resolved = await resolveKeyReference(keyRef)
          template.api_key = resolved.apiKey
          template.api_key_id = resolved.keyId
          template.api_key_pool = resolved.pool
        } else {
          const entry = rtGetDecryptedKey(table, keyRef)
          if (entry) {
            template.api_key = entry.apiKey
            template.api_key_id = entry.keyId
            template.api_key_pool = false
          } else {
            // Fallback: routing table doesn't have the decrypted key (rare —
            // possibly stale L2 cache). Resolve via key-vault directly.
            const resolved = await resolveKeyReference(keyRef)
            template.api_key = resolved.apiKey
            template.api_key_id = resolved.keyId
            template.api_key_pool = resolved.pool
          }
        }
      } else if (template.api_key) {
        // Legacy inline ciphertext (Stage-2 migration 0012 should have purged
        // these; left as a safety net during the rollout window).
        template.api_key = await decryptApiKey(template.api_key)
      }

      return template
    }

    // --- Fallback: routing table unavailable — preserve legacy DB path ---
    console.warn("[TEMPLATE] Routing table unavailable, falling back to direct DB query")
    const finalModel = await resolveModelWithLoopDetection(modelName)
    if (finalModel.hasLoop) {
      console.error(`[TEMPLATE] Model reroute loop detected: ${finalModel.loopPath}`)
      return null
    }

    const result = await db
      .select()
      .from(platform_model_templates)
      .where(
        and(
          eq(platform_model_templates.model_name, finalModel.finalModel),
          eq(platform_model_templates.is_active, true),
          isNull(platform_model_templates.deleted_at)
        )
      )
      .limit(1)

    if (result.length === 0) {
      console.warn(`[TEMPLATE] No active template found for model: ${finalModel.finalModel}`)
      return null
    }

    const rawTemplate = result[0]
    const template = {
      ...rawTemplate,
      usd_cost_per_call: Number(rawTemplate.usd_cost_per_call || 0),
      input_cost_usd_per_mtok: Number(rawTemplate.input_cost_usd_per_mtok || 0),
      output_cost_usd_per_mtok: Number(rawTemplate.output_cost_usd_per_mtok || 0),
    } as PlatformModelTemplate

    if (template.key_reference) {
      const resolved = await resolveKeyReference(template.key_reference)
      template.api_key = resolved.apiKey
      template.api_key_id = resolved.keyId
      template.api_key_pool = resolved.pool
    } else if (template.api_key) {
      template.api_key = await decryptApiKey(template.api_key)
    }

    return template
  } catch (error) {
    console.error('[TEMPLATE] Error getting active template:', error)
    Sentry.captureException(error, {
      tags: { operation: 'get_active_template_by_model' },
      extra: { modelName }
    })
    return null
  }
}

/**
 * 获取所有激活的平台模板（用于列表展示）
 *
 * Data source: routing-table. Routing-table only holds active+non-deleted
 * templates, so no extra filtering on those flags is required. Falls back to
 * a direct DB query if the routing table is unavailable.
 */
export async function getActiveTemplates(
  modelType?: 'text' | 'image' | 'transcription' | '3d'
): Promise<PlatformModelTemplate[]> {
  const table = await getRoutingTable()

  if (table) {
    let all = collectAllActiveTemplates(table)
    if (modelType) {
      all = all.filter((t) => t.model_type === modelType)
    }
    // Match legacy ordering: created_at DESC. created_at may be null for
    // catalog-projected rows; treat nulls as oldest so real rows sort first.
    all.sort((a, b) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0
      return tb - ta
    })
    return all.map(normalizePriceFields)
  }

  // Fallback: direct DB query
  console.warn("[TEMPLATE] Routing table unavailable, falling back to direct DB query (getActiveTemplates)")
  const conditions = [
    eq(platform_model_templates.is_active, true),
    isNull(platform_model_templates.deleted_at)
  ]

  if (modelType) {
    conditions.push(eq(platform_model_templates.model_type, modelType))
  }

  const results = await db
    .select()
    .from(platform_model_templates)
    .where(and(...conditions))
    .orderBy(desc(platform_model_templates.created_at))

  return results.map(r => ({
    ...r,
    usd_cost_per_call: Number(r.usd_cost_per_call || 0),
    input_cost_usd_per_mtok: Number(r.input_cost_usd_per_mtok || 0),
    output_cost_usd_per_mtok: Number(r.output_cost_usd_per_mtok || 0),
  })) as PlatformModelTemplate[]
}


/**
 * 获取平台模型模板列表（管理后台版本 - 包含所有字段）
 * 用于管理后台展示，包含 provider、corresponding_model_name 等字段
 * 注意：API 需要管理员权限
 */
export async function getPlatformModelTemplates(): Promise<Partial<PlatformModelTemplate>[]> {
  const templates = await db
    .select({
      id: platform_model_templates.id,
      model_name: platform_model_templates.model_name,
      corresponding_model_name: platform_model_templates.corresponding_model_name,
      provider: platform_model_templates.provider,
      base_url: platform_model_templates.base_url,
      key_reference: platform_model_templates.key_reference,
      model_type: platform_model_templates.model_type,
      model_description: platform_model_templates.model_description,
      series: platform_model_templates.series,
      icon: platform_model_templates.icon,
      speed: platform_model_templates.speed,
      billing_enabled: platform_model_templates.billing_enabled,
      billing_mode: platform_model_templates.billing_mode,
      usd_cost_per_call: platform_model_templates.usd_cost_per_call,
      input_cost_usd_per_mtok: platform_model_templates.input_cost_usd_per_mtok,
      output_cost_usd_per_mtok: platform_model_templates.output_cost_usd_per_mtok,
      is_recommended: platform_model_templates.is_recommended,
      group_id: platform_model_templates.group_id,
      weight: platform_model_templates.weight,
      is_active: platform_model_templates.is_active,
      created_at: platform_model_templates.created_at,
      updated_at: platform_model_templates.updated_at,
      supports_image_input: platform_model_templates.supports_image_input,
      max_input_images: platform_model_templates.max_input_images,
      is_multimodal_text_model: platform_model_templates.is_multimodal_text_model,
      size_aspect_ratio_map: platform_model_templates.size_aspect_ratio_map,
      context_window: platform_model_templates.context_window,
      max_output_tokens: platform_model_templates.max_output_tokens,
      supports_reasoning: platform_model_templates.supports_reasoning,
      supports_tool_call: platform_model_templates.supports_tool_call,
      supports_structured_output: platform_model_templates.supports_structured_output,
      models_dev_provider_id: platform_model_templates.models_dev_provider_id,
      models_dev_model_id: platform_model_templates.models_dev_model_id,
      models_dev_snapshot: platform_model_templates.models_dev_snapshot,
    })
    .from(platform_model_templates)
    .where(isNull(platform_model_templates.deleted_at))
    .orderBy(desc(platform_model_templates.created_at))

  return templates.map(t => ({
    ...t,
    usd_cost_per_call: Number(t.usd_cost_per_call || 0),
    input_cost_usd_per_mtok: Number(t.input_cost_usd_per_mtok || 0),
    output_cost_usd_per_mtok: Number(t.output_cost_usd_per_mtok || 0),
  })) as Partial<PlatformModelTemplate>[]
}

/**
 * Fetch a single template by id including admin-only fields (models.dev anchor + snapshot + i18n).
 * Returns null if not found. Does NOT decrypt apiKey — use getActiveTemplateByModel if you need runtime keys.
 */
export async function getPlatformModelTemplateById(id: string): Promise<PlatformModelTemplate | null> {
  const rows = await db
    .select()
    .from(platform_model_templates)
    .where(eq(platform_model_templates.id, id))
    .limit(1)
  if (rows.length === 0) return null
  const r = rows[0]
  return {
    ...r,
    usd_cost_per_call: Number(r.usd_cost_per_call || 0),
    input_cost_usd_per_mtok: Number(r.input_cost_usd_per_mtok || 0),
    output_cost_usd_per_mtok: Number(r.output_cost_usd_per_mtok || 0),
    api_key: generateApiKeyPlaceholder(),
  } as PlatformModelTemplate
}

/**
 * Active platform templates — same data as getActiveTemplates() without the
 * modelType filter. Kept as a separate symbol for callers wired to the legacy
 * name.
 *
 * Data source: routing-table (falls back to DB).
 */
export async function getActivePlatformModelTemplates(): Promise<PlatformModelTemplate[]> {
  const table = await getRoutingTable()

  if (table) {
    const all = collectAllActiveTemplates(table)
    all.sort((a, b) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0
      return tb - ta
    })
    return all.map(normalizePriceFields)
  }

  console.warn("[TEMPLATE] Routing table unavailable, falling back to direct DB query (getActivePlatformModelTemplates)")
  const results = await db
    .select()
    .from(platform_model_templates)
    .where(
      and(
        eq(platform_model_templates.is_active, true),
        isNull(platform_model_templates.deleted_at)
      )
    )
    .orderBy(desc(platform_model_templates.created_at))

  return results.map(r => ({
    ...r,
    usd_cost_per_call: Number(r.usd_cost_per_call || 0),
    input_cost_usd_per_mtok: Number(r.input_cost_usd_per_mtok || 0),
    output_cost_usd_per_mtok: Number(r.output_cost_usd_per_mtok || 0),
  })) as PlatformModelTemplate[]
}

/**
 * 获取推荐模板（公开版本 - 不包含敏感信息）
 * 用于前端UI展示，过滤了 provider、base_url、corresponding_model_name 等敏感字段
 *
 * Data source: routing-table. The `is_recommended` flag flows through routing-
 * table because L3 (DB) load reads the column verbatim from
 * `platform_model_templates`. The `model_display` overlay (which can flip the
 * flag) is Stage-5 work and not consumed here yet.
 *
 * TODO(stage-5): When `platform_model_templates` is slimmed and recommendation
 * lives in `model_display`, switch to reading the display map via
 * `readAllDisplay()` and mapping `code → template` via the catalog registry.
 */
export async function getRecommendedTemplates(
  modelType?: 'text' | 'image' | 'transcription' | '3d'
): Promise<Partial<PlatformModelTemplate>[]> {
  const table = await getRoutingTable()

  // Public projection: same subset of fields the legacy SELECT exposed.
  const projectPublic = (t: PlatformModelTemplate): Partial<PlatformModelTemplate> => ({
    id: t.id,
    model_name: t.model_name,
    model_type: t.model_type,
    model_description: t.model_description,
    series: t.series,
    icon: t.icon,
    billing_enabled: t.billing_enabled,
    billing_mode: t.billing_mode,
    usd_cost_per_call: Number(t.usd_cost_per_call ?? 0),
    input_cost_usd_per_mtok: Number(t.input_cost_usd_per_mtok ?? 0),
    output_cost_usd_per_mtok: Number(t.output_cost_usd_per_mtok ?? 0),
    is_recommended: t.is_recommended,
    is_active: t.is_active,
    created_at: t.created_at,
    updated_at: t.updated_at,
  })

  if (table) {
    let all = collectAllActiveTemplates(table).filter((t) => t.is_recommended === true)
    if (modelType) {
      all = all.filter((t) => t.model_type === modelType)
    }
    // Legacy ordering: model_name ASC.
    all.sort((a, b) => a.model_name.localeCompare(b.model_name))
    return all.map(projectPublic)
  }

  console.warn("[TEMPLATE] Routing table unavailable, falling back to direct DB query (getRecommendedTemplates)")
  const conditions = [
    eq(platform_model_templates.is_recommended, true),
    eq(platform_model_templates.is_active, true),
    isNull(platform_model_templates.deleted_at)
  ]

  if (modelType) {
    conditions.push(eq(platform_model_templates.model_type, modelType))
  }

  const results = await db
    .select({
      id: platform_model_templates.id,
      model_name: platform_model_templates.model_name,
      model_type: platform_model_templates.model_type,
      model_description: platform_model_templates.model_description,
      series: platform_model_templates.series,
      icon: platform_model_templates.icon,
      billing_enabled: platform_model_templates.billing_enabled,
      billing_mode: platform_model_templates.billing_mode,
      usd_cost_per_call: platform_model_templates.usd_cost_per_call,
      input_cost_usd_per_mtok: platform_model_templates.input_cost_usd_per_mtok,
      output_cost_usd_per_mtok: platform_model_templates.output_cost_usd_per_mtok,
      is_recommended: platform_model_templates.is_recommended,
      is_active: platform_model_templates.is_active,
      created_at: platform_model_templates.created_at,
      updated_at: platform_model_templates.updated_at,
    })
    .from(platform_model_templates)
    .where(and(...conditions))
    .orderBy(platform_model_templates.model_name)

  return results.map(r => ({
    ...r,
    usd_cost_per_call: Number(r.usd_cost_per_call || 0),
    input_cost_usd_per_mtok: Number(r.input_cost_usd_per_mtok || 0),
    output_cost_usd_per_mtok: Number(r.output_cost_usd_per_mtok || 0),
  })) as Partial<PlatformModelTemplate>[]
}

export async function createPlatformModelTemplate(data: {
  modelName: string
  correspondingModelName: string
  provider: string
  baseUrl: string
  apiKey?: string // 可选，如果使用keyReference则不需要
  keyReference?: string // 新增：密钥引用，格式为 provider:key_name
  usdCostPerCall: number
  inputCostUsdPerMtok: number
  outputCostUsdPerMtok: number
  billingEnabled: boolean
  billingMode: string
  modelType?: string
  modelDescription?: string
  series?: string
  icon?: string
  speed?: number // 模型速度等级 1-5
  sizeValidationMode?: 'free' | 'multiplier' | 'enum'
  sizeValidationMaxWidth?: number
  sizeValidationMaxHeight?: number
  sizeValidationMultiplier?: number
  sizeValidationEnum?: string[]
  isRecommended?: boolean // 是否在前端显示推荐badge
  groupId?: string // 关联到 model_provider_group
  weight?: number // provider 权重 (0-100)
  sizeAspectRatioMap?: Record<string, string> // size to aspectRatio mapping
  supportsImageInput?: boolean // 是否支持图像输入 (img2img)
  maxInputImages?: number | null // 最大输入图像数量
  isMultimodalTextModel?: boolean // 是否为多模态文本模型（使用 text API 但输出图像）
  // Model specification fields (from models.dev)
  contextWindow?: number | null
  maxOutputTokens?: number | null
  supportsReasoning?: boolean
  supportsToolCall?: boolean
  supportsStructuredOutput?: boolean
  // models.dev persistent anchor + snapshot
  modelsDevProviderId?: string | null
  modelsDevModelId?: string | null
  modelsDevSnapshot?: Record<string, unknown> | null
}): Promise<PlatformModelTemplate> {
  console.warn("[DEPRECATED] createPlatformModelTemplate writes to DB; this path will return 410 in Stage 4 (admin UI will switch to Redis overrides)")
  try {
    // 验证：必须提供apiKey或keyReference中的一个
    if (!data.apiKey && !data.keyReference) {
      throw new Error("Must provide either apiKey or keyReference")
    }

    if (data.apiKey && data.keyReference) {
      throw new Error("Cannot provide both apiKey and keyReference")
    }

    let encryptedApiKey: string | null = null
    let keyReference: string | null = null

    if (data.keyReference) {
      // 使用密钥引用 - 验证引用的有效性（含 "provider:*" 池引用）
      try {
        await validateKeyReference(data.keyReference)
        keyReference = data.keyReference
      } catch (error) {
        throw new Error(`Invalid key reference: ${error instanceof Error ? error.message : 'Unknown error'}`)
      }
    } else if (data.apiKey) {
      // 使用直接API密钥
      encryptedApiKey = await encryptApiKey(data.apiKey)
    }

    // 使用 USD 价格字段
    const priceFields = buildPriceUpdateFields({
      usdCostPerCall: data.usdCostPerCall,
      inputCostUsdPerMtok: data.inputCostUsdPerMtok,
      outputCostUsdPerMtok: data.outputCostUsdPerMtok,
    })

    const result = await db
      .insert(platform_model_templates)
      .values({
        model_name: data.modelName,
        corresponding_model_name: data.correspondingModelName,
        provider: data.provider,
        base_url: data.baseUrl,
        api_key: encryptedApiKey,
        key_reference: keyReference,
        billing_enabled: data.billingEnabled,
        billing_mode: data.billingMode,
        model_type: data.modelType || 'text',
        model_description: data.modelDescription || '',
        series: data.series || '',
        icon: data.icon || null,
        speed: data.speed || null,
        size_validation_mode: data.sizeValidationMode || 'free',
        size_validation_max_width: data.sizeValidationMaxWidth || null,
        size_validation_max_height: data.sizeValidationMaxHeight || null,
        size_validation_multiplier: data.sizeValidationMultiplier || null,
        size_validation_enum: data.sizeValidationEnum ? JSON.stringify(data.sizeValidationEnum) : null,
        size_aspect_ratio_map: data.sizeAspectRatioMap ? JSON.stringify(data.sizeAspectRatioMap) : null,
        is_recommended: data.isRecommended || false,
        usd_cost_per_call: toNumericString(priceFields.usd_cost_per_call, NUMERIC_PRECISION.CURRENCY),
        input_cost_usd_per_mtok: toNumericString(priceFields.input_cost_usd_per_mtok, NUMERIC_PRECISION.CURRENCY),
        output_cost_usd_per_mtok: toNumericString(priceFields.output_cost_usd_per_mtok, NUMERIC_PRECISION.CURRENCY),
        group_id: data.groupId || null,
        weight: data.weight ?? 100,
        supports_image_input: data.supportsImageInput ?? false,
        max_input_images: data.maxInputImages ?? null,
        is_multimodal_text_model: data.isMultimodalTextModel ?? false,
        context_window: data.contextWindow ?? null,
        max_output_tokens: data.maxOutputTokens ?? null,
        supports_reasoning: data.supportsReasoning ?? false,
        supports_tool_call: data.supportsToolCall ?? false,
        supports_structured_output: data.supportsStructuredOutput ?? false,
        models_dev_provider_id: data.modelsDevProviderId ?? null,
        models_dev_model_id: data.modelsDevModelId ?? null,
        models_dev_snapshot: data.modelsDevSnapshot ?? null,
      })
      .returning()

    const rawTemplate = result[0]

    // Invalidate Redis cache if template belongs to a group
    // This ensures new provider is included in health checks immediately
    if (rawTemplate.group_id) {
      await invalidateGroupCache(rawTemplate.group_id, rawTemplate.model_name)
      console.log(`[PLATFORM-MODELS] Invalidated cache for group ${rawTemplate.group_id}, model ${rawTemplate.model_name} (new template created)`)
    }

    // Return with placeholder API key for security
    return {
      ...rawTemplate,
      usd_cost_per_call: Number(rawTemplate.usd_cost_per_call || 0),
      input_cost_usd_per_mtok: Number(rawTemplate.input_cost_usd_per_mtok || 0),
      output_cost_usd_per_mtok: Number(rawTemplate.output_cost_usd_per_mtok || 0),
      api_key: generateApiKeyPlaceholder(),
    } as PlatformModelTemplate
  } catch (error) {
    console.error("Failed to create platform model template:", error)
    Sentry.captureException(error, {
      tags: { operation: 'create_platform_model_template' },
      extra: { createData: data }
    })
    const message = error instanceof Error ? error.message : "Unknown error"
    throw new Error(`Failed to create platform model template: ${message}`)
  }
}

export async function updatePlatformModelTemplate(
  templateId: string,
  data: {
    modelName: string
    correspondingModelName: string
    provider: string
    baseUrl: string
    apiKey?: string
    keyType?: "direct" | "reference"
    keyReference?: string
    usdCostPerCall: number
    inputCostUsdPerMtok: number
    outputCostUsdPerMtok: number
    billingEnabled: boolean
    billingMode: string
    modelType?: string
    modelDescription?: string
    series?: string
    icon?: string
    speed?: number // 模型速度等级 1-5
    sizeValidationMode?: 'free' | 'multiplier' | 'enum'
    sizeValidationMaxWidth?: number
    sizeValidationMaxHeight?: number
    sizeValidationMultiplier?: number
    sizeValidationEnum?: string[]
    sizeAspectRatioMap?: Record<string, string> // size to aspectRatio mapping
    isRecommended?: boolean // 是否在前端显示推荐badge
    supportsImageInput?: boolean // 是否支持图像输入 (img2img)
    maxInputImages?: number | null // 最大输入图像数量
    isMultimodalTextModel?: boolean // 是否为多模态文本模型（使用 text API 但输出图像）
    // Model specification fields (from models.dev)
    contextWindow?: number | null
    maxOutputTokens?: number | null
    supportsReasoning?: boolean
    supportsToolCall?: boolean
    supportsStructuredOutput?: boolean
    // models.dev persistent anchor + snapshot
    modelsDevProviderId?: string | null
    modelsDevModelId?: string | null
    modelsDevSnapshot?: Record<string, unknown> | null
    groupId?: string | null
    weight?: number
  },
): Promise<PlatformModelTemplate> {
  console.warn("[DEPRECATED] updatePlatformModelTemplate writes to DB; this path will return 410 in Stage 4 (admin UI will switch to Redis overrides)")
  try {
    console.log('[PLATFORM-MODELS] Update request received:', {
      templateId,
      keyType: data.keyType,
      keyReference: data.keyReference,
      hasApiKey: !!data.apiKey,
      apiKeyLength: data.apiKey?.length,
      modelDescription: data.modelDescription,
      modelDescriptionType: typeof data.modelDescription
    })

    // 验证密钥配置：确保keyType与对应的密钥字段一致
    if (data.keyType === "reference") {
      if (!data.keyReference) {
        throw new Error("Using reference key type but keyReference is missing")
      }
      // 验证密钥引用的有效性（含 "provider:*" 池引用）
      try {
        await validateKeyReference(data.keyReference)
      } catch (error) {
        throw new Error(`Invalid key reference: ${error instanceof Error ? error.message : 'Unknown error'}`)
      }
    } else if (data.keyType === "direct" && !data.apiKey) {
      // When explicitly using direct key type, an API key must be provided
      throw new Error("Using direct key type but apiKey is missing")
    }

    // Check if API key is a placeholder (not changed) or not provided
    const isPlaceholder = !data.apiKey || (data.apiKey.startsWith("pl-") && data.apiKey.length === 51)

    // 使用 USD 价格字段
    const priceFields = buildPriceUpdateFields({
      usdCostPerCall: data.usdCostPerCall,
      inputCostUsdPerMtok: data.inputCostUsdPerMtok,
      outputCostUsdPerMtok: data.outputCostUsdPerMtok,
    })

    // 基础字段（所有分支共享）
    const baseUpdates = {
      model_name: data.modelName,
      corresponding_model_name: data.correspondingModelName,
      provider: data.provider,
      base_url: data.baseUrl,
      usd_cost_per_call: toNumericString(priceFields.usd_cost_per_call, NUMERIC_PRECISION.CURRENCY),
      input_cost_usd_per_mtok: toNumericString(priceFields.input_cost_usd_per_mtok, NUMERIC_PRECISION.CURRENCY),
      output_cost_usd_per_mtok: toNumericString(priceFields.output_cost_usd_per_mtok, NUMERIC_PRECISION.CURRENCY),
      billing_enabled: data.billingEnabled,
      billing_mode: data.billingMode,
      ...(data.modelType !== undefined && { model_type: data.modelType }),
      ...(data.modelDescription !== undefined && { model_description: data.modelDescription || '' }),
      ...(data.series !== undefined && { series: data.series || '' }),
      ...(data.icon !== undefined && { icon: data.icon || null }),
      ...(data.speed !== undefined && { speed: data.speed || null }),
      ...(data.sizeValidationMode !== undefined && { size_validation_mode: data.sizeValidationMode }),
      ...(data.sizeValidationMaxWidth !== undefined && { size_validation_max_width: data.sizeValidationMaxWidth || null }),
      ...(data.sizeValidationMaxHeight !== undefined && { size_validation_max_height: data.sizeValidationMaxHeight || null }),
      ...(data.sizeValidationMultiplier !== undefined && { size_validation_multiplier: data.sizeValidationMultiplier || null }),
      ...(data.sizeValidationEnum !== undefined && { size_validation_enum: data.sizeValidationEnum ? JSON.stringify(data.sizeValidationEnum) : null }),
      ...(data.sizeAspectRatioMap !== undefined && { size_aspect_ratio_map: data.sizeAspectRatioMap ? JSON.stringify(data.sizeAspectRatioMap) : null }),
      ...(data.isRecommended !== undefined && { is_recommended: data.isRecommended }),
      supports_image_input: data.supportsImageInput ?? false,
      max_input_images: data.maxInputImages ?? null,
      is_multimodal_text_model: data.isMultimodalTextModel ?? false,
      ...(data.contextWindow !== undefined && { context_window: data.contextWindow }),
      ...(data.maxOutputTokens !== undefined && { max_output_tokens: data.maxOutputTokens }),
      ...(data.supportsReasoning !== undefined && { supports_reasoning: data.supportsReasoning }),
      ...(data.supportsToolCall !== undefined && { supports_tool_call: data.supportsToolCall }),
      ...(data.supportsStructuredOutput !== undefined && { supports_structured_output: data.supportsStructuredOutput }),
      ...(data.modelsDevProviderId !== undefined && { models_dev_provider_id: data.modelsDevProviderId }),
      ...(data.modelsDevModelId !== undefined && { models_dev_model_id: data.modelsDevModelId }),
      ...(data.modelsDevSnapshot !== undefined && { models_dev_snapshot: data.modelsDevSnapshot }),
      ...(data.groupId !== undefined && { group_id: data.groupId }),
      ...(data.weight !== undefined && { weight: data.weight }),
      updated_at: drizzleSql`CURRENT_TIMESTAMP`,
    }

    // 确定密钥字段的值
    let result
    if (data.keyType === "reference") {
      // 切换到密钥引用模式
      result = await db
        .update(platform_model_templates)
        .set({
          ...baseUpdates,
          api_key: null,
          key_reference: data.keyReference ?? null,
        })
        .where(eq(platform_model_templates.id, templateId))
        .returning()
    } else if (isPlaceholder) {
      // 保持直接密钥模式但不更新API密钥（使用占位符）
      result = await db
        .update(platform_model_templates)
        .set({
          ...baseUpdates,
          key_reference: null,
        })
        .where(eq(platform_model_templates.id, templateId))
        .returning()
    } else {
      // 切换到直接密钥模式并更新API密钥
      // At this point apiKey is guaranteed to exist (not placeholder and not reference mode)
      const encryptedApiKey = await encryptApiKey(data.apiKey!)
      result = await db
        .update(platform_model_templates)
        .set({
          ...baseUpdates,
          api_key: encryptedApiKey,
          key_reference: null,
        })
        .where(eq(platform_model_templates.id, templateId))
        .returning()
    }

    const rawTemplate = result[0]

    // Invalidate Redis cache if template belongs to a group
    // This ensures billing and other cached data is refreshed immediately
    if (rawTemplate.group_id) {
      await invalidateGroupCache(rawTemplate.group_id, rawTemplate.model_name)
      console.log(`[PLATFORM-MODELS] Invalidated cache for group ${rawTemplate.group_id}, model ${rawTemplate.model_name}`)
    }

    // Return with placeholder API key for security
    return {
      ...rawTemplate,
      usd_cost_per_call: Number(rawTemplate.usd_cost_per_call || 0),
      input_cost_usd_per_mtok: Number(rawTemplate.input_cost_usd_per_mtok || 0),
      output_cost_usd_per_mtok: Number(rawTemplate.output_cost_usd_per_mtok || 0),
      api_key: generateApiKeyPlaceholder(),
    } as PlatformModelTemplate
  } catch (error) {
    console.error("Failed to update platform model template:", error)
    Sentry.captureException(error, {
      tags: { operation: 'update_platform_model_template' },
      extra: { templateId, updateData: data }
    })
    // Preserve original error message for debugging
    const message = error instanceof Error ? error.message : "Unknown error"
    throw new Error(`Failed to update platform model template: ${message}`)
  }
}

export async function togglePlatformModelTemplateStatus(templateId: string, isActive: boolean, adminUserId: string): Promise<{ template: PlatformModelTemplate }> {
  console.warn("[DEPRECATED] togglePlatformModelTemplateStatus writes to DB; this path will return 410 in Stage 4 (admin UI will switch to Redis overrides)")
  // 检查模板是否存在
  const existingTemplate = await db
    .select()
    .from(platform_model_templates)
    .where(eq(platform_model_templates.id, templateId))

  if (existingTemplate.length === 0) {
    throw new Error("Template not found")
  }

  // 更新状态
  const updatedTemplate = await db
    .update(platform_model_templates)
    .set({
      is_active: isActive,
      updated_at: drizzleSql`CURRENT_TIMESTAMP`,
    })
    .where(eq(platform_model_templates.id, templateId))
    .returning()

  // 记录管理员操作
  await createAdminAction(adminUserId, 'toggle_platform_template_status', 'platform_model_template', templateId, {
    template_id: templateId,
    previous_status: existingTemplate[0].is_active,
    new_status: isActive,
    model_name: existingTemplate[0].model_name
  })

  // 返回带占位符的模板
  const rawTemplate = updatedTemplate[0]
  return {
    template: {
      ...rawTemplate,
      usd_cost_per_call: Number(rawTemplate.usd_cost_per_call || 0),
      input_cost_usd_per_mtok: Number(rawTemplate.input_cost_usd_per_mtok || 0),
      output_cost_usd_per_mtok: Number(rawTemplate.output_cost_usd_per_mtok || 0),
      api_key: generateApiKeyPlaceholder(),
    } as PlatformModelTemplate
  }
}

export async function deletePlatformModelTemplate(templateId: string): Promise<void> {
  console.warn("[DEPRECATED] deletePlatformModelTemplate writes to DB; this path will return 410 in Stage 4 (admin UI will switch to Redis overrides)")
  // 软删除：设置 deleted_at 时间戳
  await db
    .update(platform_model_templates)
    .set({
      deleted_at: drizzleSql`CURRENT_TIMESTAMP`,
    })
    .where(eq(platform_model_templates.id, templateId))
}

/**
 * 解析平台模型模板的API密钥
 * 支持直接存储的加密密钥和密钥引用两种方式
 */
export async function resolvePlatformTemplateApiKey(template: PlatformModelTemplate): Promise<string> {
  try {
    if (template.key_reference) {
      // 使用密钥引用（池与精确引用此处统一抽出 apiKey；此函数仅保留向后兼容签名供 dashboard 测试链路使用）
      const resolved = await resolveKeyReference(template.key_reference, "template_resolve")
      return resolved.apiKey
    } else if (template.api_key) {
      // 使用直接存储的加密密钥
      return await decryptApiKey(template.api_key)
    } else {
      throw new Error("Template has neither key_reference nor api_key")
    }
  } catch (error) {
    console.error(`Failed to resolve API key for template ${template.id}:`, error)
    throw new Error(`Failed to resolve API key for template: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

/**
 * 价格字段读取 - 直接使用 USD 字段
 */
export function extractPriceFields(template: any): {
  usdCostPerCall: number
  inputCostUsdPerMtok: number
  outputCostUsdPerMtok: number
} {
  return {
    usdCostPerCall: Number(template.usd_cost_per_call || 0),
    inputCostUsdPerMtok: Number(template.input_cost_usd_per_mtok || 0),
    outputCostUsdPerMtok: Number(template.output_cost_usd_per_mtok || 0),
  }
}

/**
 * 价格字段写入 - 直接使用 USD 字段
 */
export function buildPriceUpdateFields(prices: {
  usdCostPerCall: number
  inputCostUsdPerMtok: number
  outputCostUsdPerMtok: number
}): {
  usd_cost_per_call: number
  input_cost_usd_per_mtok: number
  output_cost_usd_per_mtok: number
} {
  return {
    usd_cost_per_call: prices.usdCostPerCall,
    input_cost_usd_per_mtok: prices.inputCostUsdPerMtok,
    output_cost_usd_per_mtok: prices.outputCostUsdPerMtok,
  }
}

/**
 * 测试平台模型模板的有效性
 */
export async function testPlatformModelTemplate(templateId: string): Promise<{
  success: boolean
  error?: string
  responseTime: number
}> {
  const startTime = Date.now()

  try {
    // 获取模板信息
    const templateResult = await db
      .select()
      .from(platform_model_templates)
      .where(eq(platform_model_templates.id, templateId))

    if (templateResult.length === 0) {
      return {
        success: false,
        error: "模板不存在",
        responseTime: Date.now() - startTime
      }
    }

    const rawTemplate = templateResult[0]
    const template = {
      ...rawTemplate,
      usd_cost_per_call: Number(rawTemplate.usd_cost_per_call || 0),
      input_cost_usd_per_mtok: Number(rawTemplate.input_cost_usd_per_mtok || 0),
      output_cost_usd_per_mtok: Number(rawTemplate.output_cost_usd_per_mtok || 0),
    } as PlatformModelTemplate

    if (!template.is_active) {
      return {
        success: false,
        error: "模板未激活",
        responseTime: Date.now() - startTime
      }
    }

    // 解析API密钥
    const apiKey = await resolvePlatformTemplateApiKey(template)

    // 根据模型类型执行不同的测试
    let testSuccess = false
    let testError: string | null = null

    try {
      if (template.model_type === 'image') {
        // 图像模型测试
        if (template.provider === 'openai') {
          // DALL-E API测试
          const testResponse = await fetch('https://api.openai.com/v1/images/generations', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model: template.corresponding_model_name || 'dall-e-3',
              prompt: 'a glowing star',
              n: 1,
              size: '1024x1024'
            }),
            signal: AbortSignal.timeout(30000)
          })

          if (testResponse.ok) {
            testSuccess = true
          } else {
            const errorData = await testResponse.json()
            testError = errorData.error?.message || `HTTP ${testResponse.status}`
          }
        } else {
          // 其他provider的图像模型 - 使用通用测试
          testError = "暂不支持该provider的图像模型测试"
        }
      } else if (template.model_type === '3d') {
        // 3D 模型测试
        if (template.provider === 'tripo') {
          // Tripo API 测试
          const testUrl = template.base_url || 'https://api.tripo3d.ai/v2/openapi'
          const testResponse = await fetch(`${testUrl}/task`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              type: 'text_to_model',
              prompt: 'a simple cube',
              model_version: 'v2.0-20240919'
            }),
            signal: AbortSignal.timeout(15000)
          })

          if (testResponse.ok) {
            testSuccess = true
          } else {
            const errorData = await testResponse.json()
            testError = errorData.message || `HTTP ${testResponse.status}`
          }
        } else {
          testError = "暂不支持该provider的3D模型测试"
        }
      } else {
        // 文本模型测试
        let testUrl = ''
        let headers: Record<string, string> = { 'Content-Type': 'application/json' }
        let body: any = {}

        if (template.provider === 'openai') {
          testUrl = template.base_url ? `${template.base_url}/chat/completions` : 'https://api.openai.com/v1/chat/completions'
          headers['Authorization'] = `Bearer ${apiKey}`
          body = {
            model: template.corresponding_model_name,
            messages: [{ role: 'user', content: 'hi' }],
            max_tokens: 10
          }
        } else if (template.provider === 'anthropic') {
          testUrl = template.base_url ? `${template.base_url}/v1/messages` : 'https://api.anthropic.com/v1/messages'
          headers['x-api-key'] = apiKey
          headers['anthropic-version'] = '2023-06-01'
          body = {
            model: template.corresponding_model_name,
            max_tokens: 10,
            messages: [{ role: 'user', content: 'hi' }]
          }
        } else {
          // Compatible provider - 默认使用OpenAI格式
          testUrl = template.base_url ? `${template.base_url}/chat/completions` : 'https://api.openai.com/v1/chat/completions'
          headers['Authorization'] = `Bearer ${apiKey}`
          body = {
            model: template.corresponding_model_name,
            messages: [{ role: 'user', content: 'hi' }],
            max_tokens: 10
          }
        }

        const testResponse = await fetch(testUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(15000)
        })

        if (testResponse.ok) {
          testSuccess = true
        } else {
          const errorData = await testResponse.json()
          testError = errorData.error?.message || `HTTP ${testResponse.status}`
        }
      }
    } catch (error) {
      testError = error instanceof Error ? error.message : "API测试请求失败"
    }

    const responseTime = Date.now() - startTime

    return {
      success: testSuccess,
      error: testError || undefined,
      responseTime
    }

  } catch (error) {
    const responseTime = Date.now() - startTime
    const errorMessage = error instanceof Error ? error.message : "Unknown error"

    return {
      success: false,
      error: errorMessage,
      responseTime
    }
  }
}
