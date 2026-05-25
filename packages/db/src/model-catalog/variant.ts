/**
 * Variant resolver — forward-compat stub.
 *
 * "Variant" is the catalog's name for derived models that live on top of a
 * base catalog model: voice clones, fine-tunes, LoRAs, persona prompts, etc.
 * They are user-/admin-created at runtime, stored in a future `model_variants`
 * table, and inherit pricing + capability + provider routing from their base
 * model unless overridden.
 *
 * For Stage 1 this file ships the contract only:
 *   - `ResolvedVariant` is the shape future callers will receive.
 *   - `resolveVariant()` always returns `null` (no variants exist yet).
 *
 * This keeps the resolver call site stable: when the table lands later,
 * implementers swap the stub body for a DB lookup and the public contract
 * does not change.
 */
import type { CatalogPricing, VariantKind } from "./define"

export interface ResolvedVariant {
  /** Stable id of the variant (NOT a catalog binding code). */
  readonly variantId: string
  /** The catalog model this variant derives from. */
  readonly baseModelName: string
  readonly kind: VariantKind
  /** Upstream provider-specific identifier (e.g. ElevenLabs voice id). */
  readonly upstreamRef: string
  /** Free-form provider call parameters merged into request payload. */
  readonly extraParams?: Record<string, unknown>
  /** If present, overrides base model's pricing fields one-by-one. */
  readonly pricingOverride?: Partial<CatalogPricing>
}

/**
 * Future implementation will SELECT from `model_variants` table by `variantId`,
 * join the base model from the catalog, and merge pricing/extra params.
 *
 * Today: always returns `null`. Callers MUST handle the `null` case (typically
 * by falling back to plain catalog lookup).
 */
export async function resolveVariant(
  _variantId: string,
): Promise<ResolvedVariant | null> {
  return null
}
