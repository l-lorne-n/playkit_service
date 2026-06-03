/**
 * Redis-backed catalog overrides.
 *
 * The catalog itself is code-defined and immutable per deploy. Admin runtime
 * actions (toggle a binding off, reweight, tune failover) flip Redis-only
 * fields layered on top of the projected base shape. This file:
 *
 *   - reads the override hashes for one or many bindings/models
 *   - applies them on top of `projectBinding` / `projectModel` outputs
 *   - tolerates Redis being down (logs, returns empty override — caller still
 *     produces a valid default catalog state)
 *
 * Redis key conventions:
 *   model:override:<bindingCode>   HASH  fields: enabled, weight
 *   model_group:override:<name>    HASH  fields: enabled, failover_enabled,
 *                                                failover_max_attempts,
 *                                                failover_delay_ms
 */
import { getRedis } from "@playkit/common/redis"
import { projectBinding, projectModel } from "./projection"
import type { ResolvedBinding } from "./registry"
import type { CatalogModel } from "./define"
import type {
  ModelProviderGroup,
  PlatformModelTemplate,
} from "../types"

export interface BindingOverride {
  enabled?: boolean
  weight?: number
}

export interface ModelOverride {
  enabled?: boolean
  failoverEnabled?: boolean
  failoverMaxAttempts?: number
  failoverDelayMs?: number
}

function bindingOverrideKey(code: string): string {
  return `model:override:${code}`
}

function modelOverrideKey(modelName: string): string {
  return `model_group:override:${modelName}`
}

function parseBoolField(raw: string | null | undefined): boolean | undefined {
  if (raw == null) return undefined
  if (raw === "1" || raw === "true") return true
  if (raw === "0" || raw === "false") return false
  return undefined
}

function parseNumField(raw: string | null | undefined): number | undefined {
  if (raw == null) return undefined
  const n = Number(raw)
  return Number.isFinite(n) ? n : undefined
}

/**
 * Read one binding's override. Returns an empty object on miss/error so callers
 * can safely spread it onto the base shape.
 */
export async function readBindingOverride(
  code: string,
): Promise<BindingOverride> {
  try {
    const redis = getRedis()
    const raw = await redis.hgetall(bindingOverrideKey(code))
    if (!raw || Object.keys(raw).length === 0) return {}
    const out: BindingOverride = {}
    const enabled = parseBoolField(raw.enabled)
    if (enabled !== undefined) out.enabled = enabled
    const weight = parseNumField(raw.weight)
    if (weight !== undefined) out.weight = weight
    return out
  } catch (err) {
    console.error(
      `[catalog-overrides] readBindingOverride('${code}') failed:`,
      err,
    )
    return {}
  }
}

export async function readModelOverride(
  modelName: string,
): Promise<ModelOverride> {
  try {
    const redis = getRedis()
    const raw = await redis.hgetall(modelOverrideKey(modelName))
    if (!raw || Object.keys(raw).length === 0) return {}
    const out: ModelOverride = {}
    const enabled = parseBoolField(raw.enabled)
    if (enabled !== undefined) out.enabled = enabled
    const failoverEnabled = parseBoolField(raw.failover_enabled)
    if (failoverEnabled !== undefined) out.failoverEnabled = failoverEnabled
    const failoverMaxAttempts = parseNumField(raw.failover_max_attempts)
    if (failoverMaxAttempts !== undefined) {
      out.failoverMaxAttempts = failoverMaxAttempts
    }
    const failoverDelayMs = parseNumField(raw.failover_delay_ms)
    if (failoverDelayMs !== undefined) out.failoverDelayMs = failoverDelayMs
    return out
  } catch (err) {
    console.error(
      `[catalog-overrides] readModelOverride('${modelName}') failed:`,
      err,
    )
    return {}
  }
}

/**
 * Bulk-read override hashes for a list of bindings using a pipeline.
 * Returns a Map keyed by binding code. Missing keys are absent from the map.
 */
export async function readBindingOverridesBulk(
  codes: readonly string[],
): Promise<Map<string, BindingOverride>> {
  const result = new Map<string, BindingOverride>()
  if (codes.length === 0) return result
  try {
    const redis = getRedis()
    const pipeline = redis.pipeline()
    for (const code of codes) pipeline.hgetall(bindingOverrideKey(code))
    const replies = await pipeline.exec()
    if (!replies) return result
    replies.forEach(([err, raw], idx) => {
      const code = codes[idx]
      if (err || !raw || typeof raw !== "object") return
      const hash = raw as Record<string, string>
      if (Object.keys(hash).length === 0) return
      const override: BindingOverride = {}
      const enabled = parseBoolField(hash.enabled)
      if (enabled !== undefined) override.enabled = enabled
      const weight = parseNumField(hash.weight)
      if (weight !== undefined) override.weight = weight
      result.set(code, override)
    })
  } catch (err) {
    console.error(`[catalog-overrides] readBindingOverridesBulk failed:`, err)
  }
  return result
}

export async function readModelOverridesBulk(
  names: readonly string[],
): Promise<Map<string, ModelOverride>> {
  const result = new Map<string, ModelOverride>()
  if (names.length === 0) return result
  try {
    const redis = getRedis()
    const pipeline = redis.pipeline()
    for (const name of names) pipeline.hgetall(modelOverrideKey(name))
    const replies = await pipeline.exec()
    if (!replies) return result
    replies.forEach(([err, raw], idx) => {
      const name = names[idx]
      if (err || !raw || typeof raw !== "object") return
      const hash = raw as Record<string, string>
      if (Object.keys(hash).length === 0) return
      const override: ModelOverride = {}
      const enabled = parseBoolField(hash.enabled)
      if (enabled !== undefined) override.enabled = enabled
      const failoverEnabled = parseBoolField(hash.failover_enabled)
      if (failoverEnabled !== undefined) {
        override.failoverEnabled = failoverEnabled
      }
      const failoverMaxAttempts = parseNumField(hash.failover_max_attempts)
      if (failoverMaxAttempts !== undefined) {
        override.failoverMaxAttempts = failoverMaxAttempts
      }
      const failoverDelayMs = parseNumField(hash.failover_delay_ms)
      if (failoverDelayMs !== undefined) {
        override.failoverDelayMs = failoverDelayMs
      }
      result.set(name, override)
    })
  } catch (err) {
    console.error(`[catalog-overrides] readModelOverridesBulk failed:`, err)
  }
  return result
}

/**
 * Apply a single binding override on top of a projected template.
 * Pure function — no Redis IO. Useful when callers pre-fetched the override map.
 */
export function applyBindingOverride(
  base: PlatformModelTemplate,
  override: BindingOverride | undefined,
): PlatformModelTemplate {
  if (!override) return base
  return {
    ...base,
    ...(override.enabled !== undefined ? { is_active: override.enabled } : {}),
    ...(override.weight !== undefined ? { weight: override.weight } : {}),
  }
}

export function applyModelOverride(
  base: ModelProviderGroup,
  override: ModelOverride | undefined,
): ModelProviderGroup {
  if (!override) return base
  // Note: ModelProviderGroup has no `is_active` column — group-level "enabled"
  // is observed by callers via the absence of any active templates. We expose
  // `override.enabled === false` to consumers by NOT mutating the group here;
  // the routing layer is expected to flip every template's is_active=false in
  // that case. The applyOverrides() helper handles that.
  return {
    ...base,
    ...(override.failoverEnabled !== undefined
      ? { enable_failover: override.failoverEnabled }
      : {}),
    ...(override.failoverMaxAttempts !== undefined
      ? { max_failover_attempts: override.failoverMaxAttempts }
      : {}),
    ...(override.failoverDelayMs !== undefined
      ? { failover_delay_ms: override.failoverDelayMs }
      : {}),
  }
}

export interface EffectiveCatalog {
  templates: PlatformModelTemplate[]
  groups: ModelProviderGroup[]
}

// ---------------------------------------------------------------------------
// Write helpers (admin runtime overrides)
// ---------------------------------------------------------------------------
// These set / clear the same Redis hashes that the readers above consume.
// Each write encodes the patch fields plus optional `audit_actor`/`audit_at`
// forensic fields (the readers ignore unknown hash fields, so this is safe
// and surfaces "who last touched this binding" via `redis-cli HGETALL`).
//
// Callers are expected to call `invalidateRoutingTable()` after these write
// helpers complete so the routing layer's L1/L2 caches re-pick up the change.
// We don't call it here to keep this module dependency-light (overrides.ts
// shouldn't import routing-table.ts to avoid circular wiring).

export interface BindingOverrideWritePatch {
  enabled?: boolean
  weight?: number
  actor?: string
}

export interface ModelOverrideWritePatch {
  enabled?: boolean
  failoverEnabled?: boolean
  failoverMaxAttempts?: number
  failoverDelayMs?: number
  actor?: string
}

function nowIso(): string {
  return new Date().toISOString()
}

/**
 * Upsert a binding override hash. Only the fields present in `patch` are
 * written — unspecified fields keep their existing Redis value (so a partial
 * patch acts like HSET, not a full hash replace).
 */
export async function writeBindingOverride(
  code: string,
  patch: BindingOverrideWritePatch,
): Promise<void> {
  const fields: Record<string, string> = {}
  if (patch.enabled !== undefined) fields.enabled = patch.enabled ? "1" : "0"
  if (patch.weight !== undefined) fields.weight = String(patch.weight)
  if (patch.actor !== undefined) fields.audit_actor = patch.actor
  fields.audit_at = nowIso()

  if (Object.keys(fields).length === 0) return
  const redis = getRedis()
  await redis.hset(bindingOverrideKey(code), fields)
}

export async function writeModelOverride(
  modelName: string,
  patch: ModelOverrideWritePatch,
): Promise<void> {
  const fields: Record<string, string> = {}
  if (patch.enabled !== undefined) fields.enabled = patch.enabled ? "1" : "0"
  if (patch.failoverEnabled !== undefined) {
    fields.failover_enabled = patch.failoverEnabled ? "1" : "0"
  }
  if (patch.failoverMaxAttempts !== undefined) {
    fields.failover_max_attempts = String(patch.failoverMaxAttempts)
  }
  if (patch.failoverDelayMs !== undefined) {
    fields.failover_delay_ms = String(patch.failoverDelayMs)
  }
  if (patch.actor !== undefined) fields.audit_actor = patch.actor
  fields.audit_at = nowIso()

  if (Object.keys(fields).length === 0) return
  const redis = getRedis()
  await redis.hset(modelOverrideKey(modelName), fields)
}

/** Drop the binding override entirely — catalog defaults apply again. */
export async function clearBindingOverride(code: string): Promise<void> {
  const redis = getRedis()
  await redis.del(bindingOverrideKey(code))
}

export async function clearModelOverride(modelName: string): Promise<void> {
  const redis = getRedis()
  await redis.del(modelOverrideKey(modelName))
}

/**
 * High-level entry: take a list of `ResolvedBinding`s + the unique models they
 * belong to, fetch all overrides in two pipelined Redis calls, and return the
 * effective projected shape with overrides applied.
 *
 * If a model override has `enabled === false`, every template in that model is
 * forced `is_active: false` so the routing layer naturally skips them.
 */
export async function applyOverrides(
  bindings: readonly ResolvedBinding[],
): Promise<EffectiveCatalog> {
  const codes = bindings.map((b) => b.code)
  const modelNames = Array.from(
    new Set(bindings.map((b) => b.model.modelName)),
  )
  const uniqueModels = new Map<string, CatalogModel>()
  for (const b of bindings) uniqueModels.set(b.model.modelName, b.model)

  const [bindingOverrides, modelOverrides] = await Promise.all([
    readBindingOverridesBulk(codes),
    readModelOverridesBulk(modelNames),
  ])

  const templates: PlatformModelTemplate[] = []
  for (const rb of bindings) {
    let t = applyBindingOverride(
      projectBinding(rb),
      bindingOverrides.get(rb.code),
    )
    const modelOv = modelOverrides.get(rb.model.modelName)
    if (modelOv?.enabled === false) {
      t = { ...t, is_active: false }
    }
    templates.push(t)
  }

  const groups: ModelProviderGroup[] = []
  for (const name of modelNames) {
    const model = uniqueModels.get(name)
    if (!model) continue
    groups.push(applyModelOverride(projectModel(model), modelOverrides.get(name)))
  }

  return { templates, groups }
}
