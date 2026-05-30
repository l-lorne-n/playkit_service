/**
 * Catalog ⇄ projected-row hash.
 *
 * Stage 5 retired the catalog ⇄ DB parity test — the DB anchor table no
 * longer carries business fields to compare against. The hash functions
 * remain for use against the *projected* (in-memory) shape, which the unit
 * test in `__tests__/hash.test.ts` exercises against fixtures.
 *
 * Hash covers only fields where both sides have authoritative truth
 * (i.e. catalog represents and the projected row stores).
 *
 * Fields deliberately EXCLUDED from the hash:
 *   - id, group_id      (derived from name; tested separately)
 *   - api_key, api_key_id  (catalog never holds these; runtime-filled)
 *   - created_at, updated_at, deleted_at  (timestamps)
 *   - models_dev_*       (synced from upstream, not catalog truth)
 *   - is_active, is_recommended  (override-layer territory)
 *   - speed              (display.ts territory; admin-editable)
 *   - models.dev specs (context_window, max_output_tokens, supports_*)
 *
 * Normalisation rules:
 *   - Numbers stringified with `String()` (matches Drizzle numeric→string).
 *   - Pricing decimal strings parsed and re-serialised to fixed precision (8).
 *   - null/undefined → empty string sentinel `''`.
 *   - Booleans → '1' / '0'.
 *   - Arrays stringified by JSON.stringify after sorting if order-insensitive.
 *   - Object keys sorted before serialisation.
 */
import { createHash } from "node:crypto"
import type { PlatformModelTemplate } from "../types"
import type { ResolvedBinding } from "./registry"

/** Normalise a numeric / decimal-string pricing field to fixed precision. */
function normPricing(v: string | number | null | undefined): string {
  if (v == null) return "0.00000000"
  const n = typeof v === "string" ? Number(v) : v
  if (!Number.isFinite(n)) return "0.00000000"
  return n.toFixed(8)
}

function normBool(v: boolean | null | undefined): string {
  return v ? "1" : "0"
}

function normString(v: string | null | undefined): string {
  return v ?? ""
}

function normNum(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return ""
  return String(v)
}

function normJsonArray(v: readonly string[] | null | undefined): string {
  if (!v || v.length === 0) return ""
  // Sort copy to be order-insensitive (catalog vs admin-edited DB row order
  // shouldn't cause hash divergence).
  return JSON.stringify([...v].sort())
}

function normJsonRecord(
  v: Record<string, string> | null | undefined,
): string {
  if (!v) return ""
  const keys = Object.keys(v).sort()
  if (keys.length === 0) return ""
  const obj: Record<string, string> = {}
  for (const k of keys) obj[k] = v[k]
  return JSON.stringify(obj)
}

interface CanonicalBindingFields {
  model_name: string
  corresponding_model_name: string
  provider: string
  base_url: string
  key_reference: string
  weight: string
  priority: string
  usd_cost_per_call: string
  input_cost_usd_per_mtok: string
  output_cost_usd_per_mtok: string
  billing_enabled: string
  billing_mode: string
  model_type: string
  is_multimodal_text_model: string
  supports_image_input: string
  max_input_images: string
  supports_audio_input: string
  max_input_audios: string
  size_validation_mode: string
  size_validation_enum: string
  size_aspect_ratio_map: string
}

function serialise(fields: CanonicalBindingFields): string {
  // Stable key order: alphabetic.
  const keys = (Object.keys(fields) as Array<keyof CanonicalBindingFields>).sort()
  return keys.map((k) => `${k}=${fields[k]}`).join("\n")
}

function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex")
}

/**
 * Canonicalise a catalog `ResolvedBinding`. The model-level capability fields
 * are inherited onto the binding's hash so we can compare them against the
 * (denormalised) DB row.
 */
export function hashBinding(rb: ResolvedBinding): string {
  const { model, binding, provider } = rb
  const cap = model.capability
  const sv = cap.sizeValidation
  // Mirror projection.mapSizeValidation so the catalog and DB rows agree on
  // the enum form. We don't import the mapper to keep hash dependencies
  // explicit and avoid coupling.
  let sizeMode = "free"
  let allowedSizes: readonly string[] | null = null
  let aspectMap: Record<string, string> | null = null
  if (sv && sv.mode === "explicit") {
    sizeMode = "enum"
    allowedSizes = sv.allowedSizes ?? null
  } else if (sv && sv.mode === "aspect") {
    sizeMode = "aspectRatio"
    aspectMap = sv.aspectRatioMap ?? null
  }

  const fields: CanonicalBindingFields = {
    model_name: model.modelName,
    corresponding_model_name: binding.correspondingModelName,
    provider: provider.id,
    base_url: provider.baseUrl,
    key_reference: provider.keyRef,
    weight: String(binding.weight),
    priority: String(binding.priority ?? 1),
    usd_cost_per_call: normPricing(model.pricing.usdCostPerCall),
    input_cost_usd_per_mtok: normPricing(model.pricing.inputUsdPerMtok),
    output_cost_usd_per_mtok: normPricing(model.pricing.outputUsdPerMtok),
    billing_enabled: normBool(model.pricing.billingEnabled),
    billing_mode: model.pricing.billingMode,
    model_type: model.modelType,
    is_multimodal_text_model: normBool(
      binding.isMultimodalTextModel ?? false,
    ),
    supports_image_input: normBool(cap.supportsImageInput ?? false),
    max_input_images: normNum(cap.maxInputImages ?? null),
    supports_audio_input: normBool(cap.supportsAudioInput ?? false),
    max_input_audios: normNum(cap.maxInputAudios ?? null),
    size_validation_mode: sizeMode,
    size_validation_enum: normJsonArray(allowedSizes),
    size_aspect_ratio_map: normJsonRecord(aspectMap),
  }
  return sha256Hex(serialise(fields))
}

/**
 * Canonicalise an actual DB row (or anything matching the
 * PlatformModelTemplate type — including projection output). MUST produce the
 * same hash as `hashBinding` for an equivalent catalog binding.
 */
export function hashDbTemplate(
  row: PlatformModelTemplate & {
    // The MPG-level capability fields are denormalised onto template rows by
    // the legacy load path; new code may pass an `mpg` companion if available.
    supports_audio_input?: boolean
    max_input_audios?: number | null
  },
): string {
  const fields: CanonicalBindingFields = {
    model_name: normString(row.model_name),
    corresponding_model_name: normString(row.corresponding_model_name),
    provider: normString(row.provider),
    base_url: normString(row.base_url),
    key_reference: normString(row.key_reference),
    weight: normNum(row.weight),
    priority: normNum(row.priority ?? 1),
    usd_cost_per_call: normPricing(row.usd_cost_per_call),
    input_cost_usd_per_mtok: normPricing(row.input_cost_usd_per_mtok),
    output_cost_usd_per_mtok: normPricing(row.output_cost_usd_per_mtok),
    billing_enabled: normBool(row.billing_enabled),
    billing_mode: normString(row.billing_mode),
    model_type: normString(row.model_type),
    is_multimodal_text_model: normBool(row.is_multimodal_text_model ?? false),
    supports_image_input: normBool(row.supports_image_input ?? false),
    max_input_images: normNum(row.max_input_images ?? null),
    supports_audio_input: normBool(row.supports_audio_input ?? false),
    max_input_audios: normNum(row.max_input_audios ?? null),
    size_validation_mode: normString(row.size_validation_mode ?? "free"),
    size_validation_enum: normJsonArray(row.size_validation_enum ?? null),
    size_aspect_ratio_map: normJsonRecord(
      (row.size_aspect_ratio_map as Record<string, string> | null) ?? null,
    ),
  }
  return sha256Hex(serialise(fields))
}
