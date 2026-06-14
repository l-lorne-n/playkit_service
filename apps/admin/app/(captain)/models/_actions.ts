"use server"

import { revalidatePath, updateTag } from "next/cache"
import { db, invalidateRoutingTable } from "@playkit/db"
import { sql } from "@playkit/db/orm"
import {
  clearBindingOverride,
  clearModelOverride,
  writeBindingOverride,
  writeModelOverride,
} from "@playkit/db/model-catalog"
import {
  BindingOverrideSchema,
  ModelDisplaySchema,
  ModelOverrideSchema,
  ResetBindingOverrideSchema,
  ResetModelOverrideSchema,
  type BindingOverrideInput,
  type ModelDisplayInput,
  type ModelOverrideInput,
  type ResetBindingOverrideInput,
  type ResetModelOverrideInput,
} from "./_schemas"
import {
  fail,
  ok,
  type ActionResult,
} from "@playkit/console/server"
import { isActor, requireActorPlatformRole } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

/**
 * Stage-4 server actions.
 *
 * The catalog (providers + models + bindings + defaults) is code-defined under
 * `packages/db/src/model-catalog/`. Structural changes happen in PRs, not
 * here. These actions only flip Stage-4 surfaces:
 *
 *   - Redis runtime overrides (per-binding kill switch + weight, per-model
 *     failover knobs) — written via `@playkit/db/model-catalog` write helpers
 *   - `model_display` table (marketing/UX knobs keyed by code)
 *
 * Every successful write invalidates the routing-table cache so the runtime
 * picks up the change on the next request, and bumps Next's `models` tag.
 */

const MAINTAINERS = [
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

async function invalidate(): Promise<void> {
  updateTag("models")
  revalidatePath("/models")
  // Route runtime cache: defensive try/catch so the action result reflects
  // the success of the override write, not Redis flakiness.
  try {
    await invalidateRoutingTable()
  } catch (err) {
    console.error("[ACTION] invalidateRoutingTable failed", err)
  }
}

// ---------------------------------------------------------------------------
// Binding overrides (toggle, weight, reset)
// ---------------------------------------------------------------------------

export async function toggleBindingAction(
  input: BindingOverrideInput,
): Promise<ActionResult<{ code: string; enabled: boolean }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(BindingOverrideSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  if (data.enabled === undefined) {
    return fail("VALIDATION", "缺少 enabled 字段")
  }

  try {
    await writeBindingOverride(data.code, {
      enabled: data.enabled,
      actor: actor.userId,
    })

    await writeAudit(actor, {
      action: data.enabled ? "binding_enable" : "binding_disable",
      targetType: "catalog_binding",
      targetId: data.code,
      details: { code: data.code, enabled: data.enabled },
    })

    await invalidate()
    return ok({ code: data.code, enabled: data.enabled })
  } catch (err) {
    console.error("[ACTION] toggleBindingAction 失败", err)
    return fail("INTERNAL", "切换 binding 状态失败")
  }
}

export async function updateBindingWeightAction(
  input: BindingOverrideInput,
): Promise<ActionResult<{ code: string; weight: number }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(BindingOverrideSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  if (data.weight === undefined) {
    return fail("VALIDATION", "缺少 weight 字段")
  }

  try {
    await writeBindingOverride(data.code, {
      weight: data.weight,
      actor: actor.userId,
    })

    await writeAudit(actor, {
      action: "binding_update_weight",
      targetType: "catalog_binding",
      targetId: data.code,
      details: { code: data.code, weight: data.weight },
    })

    await invalidate()
    return ok({ code: data.code, weight: data.weight })
  } catch (err) {
    console.error("[ACTION] updateBindingWeightAction 失败", err)
    return fail("INTERNAL", "更新 binding 权重失败")
  }
}

export async function resetBindingOverrideAction(
  input: ResetBindingOverrideInput,
): Promise<ActionResult<{ code: string }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(ResetBindingOverrideSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await clearBindingOverride(data.code)

    await writeAudit(actor, {
      action: "binding_reset_override",
      targetType: "catalog_binding",
      targetId: data.code,
      details: { code: data.code },
    })

    await invalidate()
    return ok({ code: data.code })
  } catch (err) {
    console.error("[ACTION] resetBindingOverrideAction 失败", err)
    return fail("INTERNAL", "重置 binding override 失败")
  }
}

// ---------------------------------------------------------------------------
// Model-group overrides (toggle, failover knobs, reset)
// ---------------------------------------------------------------------------

export async function toggleModelGroupActiveAction(
  input: ModelOverrideInput,
): Promise<ActionResult<{ modelName: string; enabled: boolean }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(ModelOverrideSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  if (data.enabled === undefined) {
    return fail("VALIDATION", "缺少 enabled 字段")
  }

  try {
    await writeModelOverride(data.modelName, {
      enabled: data.enabled,
      actor: actor.userId,
    })

    await writeAudit(actor, {
      action: data.enabled ? "model_group_enable" : "model_group_disable",
      targetType: "catalog_model",
      targetId: data.modelName,
      details: { modelName: data.modelName, enabled: data.enabled },
    })

    await invalidate()
    return ok({ modelName: data.modelName, enabled: data.enabled })
  } catch (err) {
    console.error("[ACTION] toggleModelGroupActiveAction 失败", err)
    return fail("INTERNAL", "切换模型组状态失败")
  }
}

export async function updateModelGroupFailoverAction(
  input: ModelOverrideInput,
): Promise<ActionResult<{ modelName: string }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(ModelOverrideSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  if (
    data.failoverEnabled === undefined &&
    data.maxAttempts === undefined &&
    data.delayMs === undefined
  ) {
    return fail("VALIDATION", "未提供任何 failover 字段")
  }

  try {
    await writeModelOverride(data.modelName, {
      failoverEnabled: data.failoverEnabled,
      failoverMaxAttempts: data.maxAttempts,
      failoverDelayMs: data.delayMs,
      actor: actor.userId,
    })

    await writeAudit(actor, {
      action: "model_group_update_failover",
      targetType: "catalog_model",
      targetId: data.modelName,
      details: {
        modelName: data.modelName,
        failoverEnabled: data.failoverEnabled,
        maxAttempts: data.maxAttempts,
        delayMs: data.delayMs,
      },
    })

    await invalidate()
    return ok({ modelName: data.modelName })
  } catch (err) {
    console.error("[ACTION] updateModelGroupFailoverAction 失败", err)
    return fail("INTERNAL", "更新 failover 配置失败")
  }
}

export async function resetModelOverrideAction(
  input: ResetModelOverrideInput,
): Promise<ActionResult<{ modelName: string }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(ResetModelOverrideSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await clearModelOverride(data.modelName)

    await writeAudit(actor, {
      action: "model_group_reset_override",
      targetType: "catalog_model",
      targetId: data.modelName,
      details: { modelName: data.modelName },
    })

    await invalidate()
    return ok({ modelName: data.modelName })
  } catch (err) {
    console.error("[ACTION] resetModelOverrideAction 失败", err)
    return fail("INTERNAL", "重置模型 override 失败")
  }
}

// ---------------------------------------------------------------------------
// model_display upsert (marketing / UX knobs)
// ---------------------------------------------------------------------------

export async function upsertModelDisplayAction(
  input: ModelDisplayInput,
): Promise<ActionResult<{ code: string }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(ModelDisplaySchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  // Build the SET clause dynamically so an UPSERT only overwrites the fields
  // the user actually edited. `EXCLUDED` references the proposed INSERT row.
  try {
    await db.execute(sql`
      INSERT INTO model_display (
        code,
        scope,
        is_recommended,
        display_order,
        badge_text,
        description_override,
        icon_override,
        updated_at,
        updated_by
      ) VALUES (
        ${data.code},
        ${data.scope},
        ${data.is_recommended ?? false},
        ${data.display_order ?? 0},
        ${data.badge_text ?? null},
        ${data.description_override ?? null},
        ${data.icon_override ?? null},
        NOW(),
        ${actor.userId}
      )
      ON CONFLICT (code) DO UPDATE SET
        scope = EXCLUDED.scope,
        is_recommended = COALESCE(${data.is_recommended ?? null}, model_display.is_recommended),
        display_order = COALESCE(${data.display_order ?? null}, model_display.display_order),
        badge_text = ${data.badge_text === undefined ? sql`model_display.badge_text` : data.badge_text},
        description_override = ${data.description_override === undefined ? sql`model_display.description_override` : data.description_override},
        icon_override = ${data.icon_override === undefined ? sql`model_display.icon_override` : data.icon_override},
        updated_at = NOW(),
        updated_by = ${actor.userId}
    `)

    await writeAudit(actor, {
      action: "model_display_upsert",
      targetType: "model_display",
      targetId: data.code,
      details: {
        scope: data.scope,
        is_recommended: data.is_recommended,
        display_order: data.display_order,
        badge_text: data.badge_text,
      },
    })

    await invalidate()
    return ok({ code: data.code })
  } catch (err) {
    console.error("[ACTION] upsertModelDisplayAction 失败", err)
    return fail("INTERNAL", "保存展示配置失败")
  }
}

// ---------------------------------------------------------------------------
// Suspended: models.dev snapshot refresh.
// In the pre-catalog world this fetched models.dev and wrote a snapshot into
// a template row. The catalog now owns the spec; the replacement is a PR
// against `packages/db/src/model-catalog/models/*.ts`. We keep the action
// signature so any callers (UI buttons, scripts) get a clear retirement
// notice instead of a 500.
// ---------------------------------------------------------------------------
export async function refreshModelsDevSnapshotAction(): Promise<
  ActionResult<{ suspended: true }>
> {
  return fail(
    "VALIDATION",
    "已停用：catalog 时代的等价操作是修改 packages/db/src/model-catalog 并发起 PR",
  )
}

// ---------------------------------------------------------------------------
// Manual routing-cache flush.
//
// The routing table is cached in two layers: L2 Redis (shared, 30-min TTL) and
// a per-instance L1 memory cache (60-s TTL). `invalidateRoutingTable()` deletes
// the shared L2 key and zeroes L1 on THIS instance. Other warm instances keep
// their L1 for up to its TTL, then reload from the now-empty L2 → fresh catalog.
//
// Use this after a code-catalog deploy (model/provider/binding changes) so the
// running fleet picks up the new routing immediately instead of waiting out the
// L2 TTL. Override writes already flush automatically; this is the manual lever
// for code-side changes that don't go through an override write.
// ---------------------------------------------------------------------------
export async function flushRoutingCacheAction(): Promise<
  ActionResult<{ flushedAt: number }>
> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  try {
    await invalidateRoutingTable()
    await writeAudit(actor, {
      action: "routing_cache_flush",
      targetType: "routing_table",
      targetId: "global",
      details: {},
    })
    return ok({ flushedAt: Date.now() })
  } catch (err) {
    console.error("[ACTION] flushRoutingCacheAction 失败", err)
    return fail("INTERNAL", "刷新路由缓存失败")
  }
}
