/**
 * Stage-4 schemas: runtime overrides + display knobs.
 *
 * The pre-Stage-4 schemas (Create/Update/Delete Group + Template + many more)
 * have been retired together with the DB-direct edit path. The catalog is now
 * code-defined: structural changes go through a PR to
 * `packages/db/src/model-catalog/*` and the admin UI only writes:
 *   - Redis runtime overrides (kill switches, weights, failover tuning)
 *   - the `model_display` table (marketing/UX knobs)
 */
import { z } from "zod"

const DisplayScopeEnum = z.enum(["model", "binding"])

/** Toggle a binding on/off and/or update its weight. */
export const BindingOverrideSchema = z.object({
  code: z.string().min(1, "binding code required"),
  enabled: z.boolean().optional(),
  weight: z.coerce.number().int().min(0).max(100).optional(),
})

/** Toggle a model on/off and/or tune its failover knobs. */
export const ModelOverrideSchema = z.object({
  modelName: z.string().min(1, "modelName required"),
  enabled: z.boolean().optional(),
  failoverEnabled: z.boolean().optional(),
  maxAttempts: z.coerce.number().int().min(1).max(10).optional(),
  delayMs: z.coerce.number().int().min(0).max(60_000).optional(),
})

export const ResetBindingOverrideSchema = z.object({
  code: z.string().min(1),
})

export const ResetModelOverrideSchema = z.object({
  modelName: z.string().min(1),
})

/**
 * Upsert into `model_display`. `code` is either a `modelName` (scope='model')
 * or a `bindingCode` (scope='binding'); the caller is responsible for picking
 * the correct scope. All editable knobs are optional — `undefined` means
 * "don't change this field".
 *
 * Note: `description_override` here is plain text and loses the catalog's
 * JSON i18n shape. Use sparingly; prefer editing the catalog source.
 */
export const ModelDisplaySchema = z.object({
  code: z.string().min(1),
  scope: DisplayScopeEnum,
  is_recommended: z.boolean().optional(),
  display_order: z.coerce.number().int().min(0).max(10_000).optional(),
  badge_text: z.string().max(64).nullable().optional(),
  description_override: z.string().max(2000).nullable().optional(),
  icon_override: z.string().max(500).nullable().optional(),
})

export type BindingOverrideInput = z.infer<typeof BindingOverrideSchema>
export type ModelOverrideInput = z.infer<typeof ModelOverrideSchema>
export type ResetBindingOverrideInput = z.infer<typeof ResetBindingOverrideSchema>
export type ResetModelOverrideInput = z.infer<typeof ResetModelOverrideSchema>
export type ModelDisplayInput = z.infer<typeof ModelDisplaySchema>
