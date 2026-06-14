/**
 * Catalog → legacy DB-shape projection.
 *
 * Converts a `ResolvedBinding` into the same `PlatformModelTemplate` shape that
 * `loadFromDBAndCache` produces today, and a `CatalogModel` into the matching
 * `ModelProviderGroup` shape. Downstream consumers (apps/api routing-table,
 * apps/admin readers) should see no shape change after migration.
 *
 * Invariants (matter for FK consistency):
 *   - `PlatformModelTemplate.id   === codeToUuid(binding.code)`
 *   - `PlatformModelTemplate.group_id === modelNameToUuid(modelName)`
 *   - `ModelProviderGroup.id          === modelNameToUuid(modelName)`
 *
 * Field fill rules:
 *   - `is_active`: from the binding's `enabled` flag (default true) — a binding
 *     can be turned off in code; the overrides layer (Redis) can still flip it
 *     either way at runtime.
 *   - `api_key`: always `null`. Plaintext keys never leave the DB.
 *   - `api_key_id`: always `null`. Routing-table fills it from the decrypted
 *     pool at request time.
 *   - `api_key_pool`: derived as `keyRef.endsWith(':*')`.
 *   - Dates / models_dev_* / display knobs: defaulted to null/false; the
 *     overrides + display layers overlay anything real.
 */
import { codeToUuid, modelNameToUuid } from "./namespace"
import type { ResolvedBinding } from "./registry"
import type { CatalogModel, ImageSizeValidation } from "./define"
import type {
  ModelProviderGroup,
  PlatformModelTemplate,
} from "../types"

/**
 * Denormalized capability fields, as they land on a template/group row. This is
 * the single place the per-modelType capability union is flattened back into
 * the flat DB-shape; every consumer downstream sees this fixed set with safe
 * defaults, never the union.
 */
export interface FlatCapabilityFields {
  supports_image_input: boolean
  max_input_images: number | null
  supports_audio_input: boolean
  max_input_audios: number | null
  supports_subtitle: boolean
  supports_subtitle_granularity: string[] | null
  supports_interjections: boolean
  context_window: number | null
  max_output_tokens: number | null
  supports_reasoning: boolean
  supports_tool_call: boolean
  supports_structured_output: boolean
}

const EMPTY_CAPABILITY_FIELDS: FlatCapabilityFields = {
  supports_image_input: false,
  max_input_images: null,
  supports_audio_input: false,
  max_input_audios: null,
  supports_subtitle: false,
  supports_subtitle_granularity: null,
  supports_interjections: false,
  context_window: null,
  max_output_tokens: null,
  supports_reasoning: false,
  supports_tool_call: false,
  supports_structured_output: false,
}

/**
 * Narrow a model's capability union by `modelType` and flatten it to the
 * denormalized field set. This is the ONLY place that reads `model.capability.*`
 * per type; projection/group code just spreads the result, so the union never
 * leaks past this function.
 */
export function flattenCapability(model: CatalogModel): FlatCapabilityFields {
  switch (model.modelType) {
    case "text": {
      const c = model.capability
      return {
        ...EMPTY_CAPABILITY_FIELDS,
        supports_image_input: c.supportsImageInput ?? false,
        max_input_images: c.maxInputImages ?? null,
        supports_audio_input: c.supportsAudioInput ?? false,
        max_input_audios: c.maxInputAudios ?? null,
        context_window: c.contextWindow ?? null,
        max_output_tokens: c.maxOutputTokens ?? null,
        supports_reasoning: c.supportsReasoning ?? false,
        supports_tool_call: c.supportsToolCall ?? false,
        supports_structured_output: c.supportsStructuredOutput ?? false,
      }
    }
    case "image": {
      const c = model.capability
      return {
        ...EMPTY_CAPABILITY_FIELDS,
        supports_image_input: c.supportsImageInput ?? false,
        max_input_images: c.maxInputImages ?? null,
      }
    }
    case "tts": {
      const c = model.capability
      return {
        ...EMPTY_CAPABILITY_FIELDS,
        supports_subtitle: c.supportsSubtitle ?? false,
        supports_subtitle_granularity: c.supportsSubtitleGranularity
          ? [...c.supportsSubtitleGranularity]
          : null,
        supports_interjections: c.supportsInterjections ?? false,
      }
    }
    case "transcription":
    case "3d":
      return { ...EMPTY_CAPABILITY_FIELDS }
  }
}

/** Size validation lives only on image models; everything else is unconstrained. */
function modelSizeValidation(model: CatalogModel): ImageSizeValidation | null {
  return model.modelType === "image"
    ? model.capability.sizeValidation ?? null
    : null
}

/**
 * Map catalog `sizeValidation` shape to the DB enum.
 *
 * DB CHECK constraint allows only: 'free' | 'multiplier' | 'enum' | 'aspectRatio'.
 * Catalog only models the modes we actually need:
 *   null       → 'free'
 *   'explicit' → 'enum'        (caller picks from allowedSizes)
 *   'aspect'   → 'aspectRatio' (caller picks an aspect key, mapped via aspectRatioMap)
 *
 * The 'multiplier' mode is legacy and not modeled by the catalog. Callers that
 * need multiplier-mode validation should live in DB-only territory or extend
 * ImageCapability later.
 */
function mapSizeValidation(sv: ImageSizeValidation | null): {
  size_validation_mode: PlatformModelTemplate["size_validation_mode"]
  size_validation_enum: string[] | null
  size_aspect_ratio_map: Record<string, string> | null
} {
  if (!sv || sv.mode === null) {
    return {
      size_validation_mode: "free",
      size_validation_enum: null,
      size_aspect_ratio_map: null,
    }
  }
  if (sv.mode === "explicit") {
    return {
      size_validation_mode: "enum",
      size_validation_enum: sv.allowedSizes ? [...sv.allowedSizes] : null,
      size_aspect_ratio_map: null,
    }
  }
  // "aspect"
  return {
    size_validation_mode: "aspectRatio",
    size_validation_enum: null,
    size_aspect_ratio_map: sv.aspectRatioMap
      ? { ...sv.aspectRatioMap }
      : null,
  }
}

/**
 * Split a catalog `modelsDevId` ("providerId/modelId") into its parts for the
 * legacy `models_dev_provider_id` / `models_dev_model_id` template fields.
 * Returns nulls when absent or malformed (the anchor is optional metadata).
 */
function splitModelsDevId(modelsDevId: string | undefined): {
  providerId: string | null
  modelId: string | null
} {
  if (!modelsDevId) return { providerId: null, modelId: null }
  const slash = modelsDevId.indexOf("/")
  if (slash <= 0 || slash === modelsDevId.length - 1) {
    return { providerId: null, modelId: null }
  }
  return {
    providerId: modelsDevId.slice(0, slash),
    modelId: modelsDevId.slice(slash + 1),
  }
}

/**
 * Project one `ResolvedBinding` into a `PlatformModelTemplate` row shape.
 *
 * Shape contract: every property name MUST match `PlatformModelTemplate` in
 * `packages/db/src/types.ts`. Adding a field to the type requires adding it
 * here (with a safe default if catalog doesn't model it).
 *
 * `dbIdLookup` (optional) — map of binding `code` → DB-actual row id. Staging
 * carries 19 pre-uuidv5 historical anchor rows whose `id` is a random UUID,
 * not `codeToUuid(code)`. Legacy FK references (model_usage.template_id,
 * generation_tasks.template_id) still point at those historical ids. If
 * routing-table emits the catalog-derived uuidv5 id while the DB row holds the
 * legacy random id, every downstream INSERT touching template_id would FK-fail.
 *
 *   - lookup provided + has this code  → use the DB-actual id (FK-safe path)
 *   - lookup provided + miss this code → catalog-only binding (reconciler will
 *                                        INSERT with uuidv5 id); use uuidv5
 *   - lookup absent                    → unit-test / pure-projection path; use
 *                                        uuidv5 for backward compat
 */
export function projectBinding(
  rb: ResolvedBinding,
  dbIdLookup?: ReadonlyMap<string, string>,
): PlatformModelTemplate {
  const { model, binding, provider, code, anchorUuid } = rb
  const sv = mapSizeValidation(modelSizeValidation(model))
  const cap = flattenCapability(model)
  const isPool = provider.keyRef.endsWith(":*")
  const id = dbIdLookup?.get(code) ?? anchorUuid

  return {
    id,
    code,
    model_name: model.modelName,
    corresponding_model_name: binding.correspondingModelName,
    provider: provider.id,
    base_url: binding.baseUrl ?? provider.baseUrl,
    sdk_type: binding.sdkType ?? provider.sdkType,
    // The catalog never holds plaintext keys; runtime fills these from
    // provider_keys + the routing-table pool.
    api_key: null,
    api_key_id: null,
    api_key_pool: isPool,
    key_reference: provider.keyRef,

    // Pricing — MODEL-level (what the user pays), uniform across providers.
    // Pass through catalog decimal strings; DB type accepts string|number.
    usd_cost_per_call: model.pricing.usdCostPerCall,
    input_cost_usd_per_mtok: model.pricing.inputUsdPerMtok,
    output_cost_usd_per_mtok: model.pricing.outputUsdPerMtok,

    // Activation: honor the catalog binding's `enabled` flag (default true) so a
    // binding can be turned OFF in code (e.g. a supplier account out of balance)
    // without deleting it; the runtime overrides layer can still flip this either way.
    is_active: binding.enabled !== false,
    // Display knobs default to safe values; display.ts overlay supplies real values.
    is_recommended: model.display.isRecommended ?? false,
    billing_enabled: model.pricing.billingEnabled,
    billing_mode: model.pricing.billingMode,
    model_type: model.modelType,
    model_description: model.display.description,
    series: model.display.series ?? "",
    icon: model.display.icon ?? null,
    speed: model.display.speed ?? null,

    // Size validation
    size_validation_mode: sv.size_validation_mode,
    size_validation_max_width: null,
    size_validation_max_height: null,
    size_validation_multiplier: null,
    size_validation_enum: sv.size_validation_enum,
    size_aspect_ratio_map: sv.size_aspect_ratio_map,

    // Lifecycle / timestamps — catalog has no concept of these.
    deleted_at: null,
    created_at: null,
    updated_at: null,

    // Group membership: catalog model name maps to a single MPG row id.
    group_id: modelNameToUuid(model.modelName),
    weight: binding.weight,
    priority: binding.priority ?? 1,
    is_official: binding.isOfficial ?? false,

    // Capability — model-level fields apply to all bindings. Flattened from the
    // per-modelType union; absent fields default to false/null (see flattenCapability).
    supports_image_input: cap.supports_image_input,
    max_input_images: cap.max_input_images,
    supports_subtitle: cap.supports_subtitle,
    supports_subtitle_granularity: cap.supports_subtitle_granularity,
    supports_interjections: cap.supports_interjections,
    // Per-binding override wins; else model-level default (none).
    is_multimodal_text_model:
      binding.isMultimodalTextModel ?? false,

    // models.dev-aligned specs — authored into the catalog by
    // `pnpm catalog:sync-models-dev` (text models only). Undefined → null/false.
    context_window: cap.context_window,
    max_output_tokens: cap.max_output_tokens,
    supports_reasoning: cap.supports_reasoning,
    supports_tool_call: cap.supports_tool_call,
    supports_structured_output: cap.supports_structured_output,
    models_dev_provider_id: splitModelsDevId(model.modelsDevId).providerId,
    models_dev_model_id: splitModelsDevId(model.modelsDevId).modelId,
    models_dev_snapshot: null,
    // Side-channel: code is not on PlatformModelTemplate type. The anchor uuid
    // is the link key; consumers that need the binding code can derive it via
    // `getBindingByAnchorUuid(id).code`.
    // (No 'code' field here to stay faithful to the existing type.)
  } satisfies PlatformModelTemplate
}

/**
 * Project a `CatalogModel` into a `ModelProviderGroup` row shape.
 *
 * The MPG carries model-level metadata (description, capability flags, failover
 * config, size validation defaults). Per-binding fields go on the templates.
 */
export function projectModel(m: CatalogModel): ModelProviderGroup {
  const sv = mapSizeValidation(modelSizeValidation(m))
  const cap = flattenCapability(m)
  return {
    id: modelNameToUuid(m.modelName),
    model_name: m.modelName,
    model_type: m.modelType,
    description: m.display.description,
    enable_failover: m.failover.enabled,
    max_failover_attempts: m.failover.maxAttempts,
    failover_delay_ms: m.failover.delayMs,
    icon: m.display.icon ?? null,
    created_at: new Date(0).toISOString(),
    updated_at: new Date(0).toISOString(),
    deleted_at: null,

    supports_image_input: cap.supports_image_input,
    max_input_images: cap.max_input_images,
    // Group-level isMultimodalTextModel: true iff any binding declares it.
    is_multimodal_text_model: m.providers.some(
      (b) => b.isMultimodalTextModel === true,
    ),
    supports_audio_input: cap.supports_audio_input,
    max_input_audios: cap.max_input_audios,
    supports_subtitle: cap.supports_subtitle,
    supports_subtitle_granularity: cap.supports_subtitle_granularity,
    // NOTE: models.dev-aligned specs (context_window / max_output_tokens /
    // supports_*) live on PlatformModelTemplate (see projectBinding), which is
    // what feeds the dashboard via getActiveTemplates. ModelProviderGroup does
    // not carry them, so projectModel intentionally omits them.

    size_validation_mode: sv.size_validation_mode ?? null,
    size_validation_max_width: null,
    size_validation_max_height: null,
    size_validation_multiplier: null,
    size_validation_enum: sv.size_validation_enum,
    size_aspect_ratio_map: sv.size_aspect_ratio_map,
  } satisfies ModelProviderGroup
}

// Re-exported helpers so callers don't need to import directly from registry.
export { codeToUuid, modelNameToUuid }
