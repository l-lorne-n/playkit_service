/**
 * Catalog UUID namespace + deterministic id derivation.
 *
 * Anchor UUIDs for `platform_model_templates` rows are derived from the catalog
 * binding code (e.g. `gpt-4o@openai`) so the same code always produces the same
 * anchor row id across instances and deployments. Likewise model-group ids are
 * derived from the model name.
 *
 * DO NOT CHANGE `CATALOG_NAMESPACE_UUID` once any catalog data has been written
 * to production — every anchor uuid (and therefore every FK that references it)
 * is computed from this namespace. Rotating it would orphan all existing rows.
 */
import { v5 as uuidv5 } from "uuid"

export const CATALOG_NAMESPACE_UUID =
  "8c0e1a4d-7b34-5e92-9f3c-d2a18f7e4b65" as const

/**
 * Deterministic uuid for a binding (template anchor row id) given its catalog code.
 * `code` is the string returned by `makeBindingCode()`, e.g. `gpt-4o@openai`.
 */
export function codeToUuid(code: string): string {
  return uuidv5(code, CATALOG_NAMESPACE_UUID)
}

/**
 * Deterministic uuid for a model-group anchor row, given the catalog model name.
 * Namespaced separately from binding codes so that the model name "openai" and
 * the binding code "openai" (hypothetical) could never collide.
 */
export function modelNameToUuid(modelName: string): string {
  return uuidv5(`model:${modelName}`, CATALOG_NAMESPACE_UUID)
}

/**
 * Build the canonical catalog code for a `(modelName, providerId)` pair.
 * Format: `${modelName}@${providerId}` — chosen because '@' is illegal inside
 * both modelName and providerId, so the code is unambiguously parseable.
 */
export function makeBindingCode(
  modelName: string,
  providerId: string,
): string {
  return `${modelName}@${providerId}`
}
