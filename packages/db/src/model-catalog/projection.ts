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
 *   - `is_active`: always `true` here. Runtime disable is applied by the
 *     overrides layer (Redis), not by projection. This keeps the projection
 *     pure and idempotent.
 *   - `api_key`: always `null`. Plaintext keys never leave the DB.
 *   - `api_key_id`: always `null`. Routing-table fills it from the decrypted
 *     pool at request time.
 *   - `api_key_pool`: derived as `keyRef.endsWith(':*')`.
 *   - Dates / models_dev_* / display knobs: defaulted to null/false; the
 *     overrides + display layers overlay anything real.
 */
import { codeToUuid, modelNameToUuid } from "./namespace"
import type { ResolvedBinding } from "./registry"
import type {
  CatalogCapability,
  CatalogModel,
} from "./define"
import type {
  ModelProviderGroup,
  PlatformModelTemplate,
} from "../types"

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
 * CatalogCapability later.
 */
function mapSizeValidation(cap: CatalogCapability): {
  size_validation_mode: PlatformModelTemplate["size_validation_mode"]
  size_validation_enum: string[] | null
  size_aspect_ratio_map: Record<string, string> | null
} {
  const sv = cap.sizeValidation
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
  const sv = mapSizeValidation(model.capability)
  const isPool = provider.keyRef.endsWith(":*")
  const id = dbIdLookup?.get(code) ?? anchorUuid

  return {
    id,
    code,
    model_name: model.modelName,
    corresponding_model_name: binding.correspondingModelName,
    provider: provider.id,
    base_url: provider.baseUrl,
    // The catalog never holds plaintext keys; runtime fills these from
    // provider_keys + the routing-table pool.
    api_key: null,
    api_key_id: null,
    api_key_pool: isPool,
    key_reference: provider.keyRef,

    // Pricing — pass through catalog decimal strings; DB type accepts string|number.
    usd_cost_per_call: binding.pricing.usdCostPerCall,
    input_cost_usd_per_mtok: binding.pricing.inputUsdPerMtok,
    output_cost_usd_per_mtok: binding.pricing.outputUsdPerMtok,

    // Activation: projection always emits true. Overrides layer flips this.
    is_active: true,
    // Display knobs default to safe values; display.ts overlay supplies real values.
    is_recommended: false,
    billing_enabled: binding.pricing.billingEnabled,
    billing_mode: binding.pricing.billingMode,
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

    // Capability — model-level fields apply to all bindings.
    supports_image_input: model.capability.supportsImageInput ?? false,
    max_input_images: model.capability.maxInputImages ?? null,
    // Per-binding override wins; else model-level default (none).
    is_multimodal_text_model:
      binding.isMultimodalTextModel ?? false,

    // models.dev specs not modeled by catalog — runtime sync may fill later.
    context_window: null,
    max_output_tokens: null,
    supports_reasoning: false,
    supports_tool_call: false,
    supports_structured_output: false,
    models_dev_provider_id: null,
    models_dev_model_id: null,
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
  const sv = mapSizeValidation(m.capability)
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

    supports_image_input: m.capability.supportsImageInput ?? false,
    max_input_images: m.capability.maxInputImages ?? null,
    // Group-level isMultimodalTextModel: true iff any binding declares it.
    is_multimodal_text_model: m.providers.some(
      (b) => b.isMultimodalTextModel === true,
    ),
    supports_audio_input: m.capability.supportsAudioInput ?? false,
    max_input_audios: m.capability.maxInputAudios ?? null,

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
