"use server"

import { revalidatePath, updateTag } from "next/cache"
import {
  setCircuitBreakerDbConfig,
  setGlobalLastResort,
  setGlobalLastResortEnabled,
  type ModelType,
} from "@playkit/db"
import {
  resetAllCircuits,
  resetModelCircuit,
  setCircuitBreakerConfig,
} from "@/lib/ai/circuit-breaker"
import {
  ResetCircuitSchema,
  SetGlobalLastResortEnabledSchema,
  SetGlobalLastResortSlotSchema,
  UpdateCircuitBreakerSchema,
  type ResetCircuitInput,
  type SetGlobalLastResortEnabledInput,
  type SetGlobalLastResortSlotInput,
  type UpdateCircuitBreakerInput,
} from "./_schemas"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { isActor, requireActorPlatformRole } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

const MANAGERS = [
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

function revalidate(): void {
  updateTag("failover-config")
  revalidatePath("/failover")
}

export async function updateCircuitBreakerAction(
  input: UpdateCircuitBreakerInput,
): Promise<ActionResult<{ ok: true }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateCircuitBreakerSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await Promise.all([
      setCircuitBreakerConfig({
        failureThreshold: data.failureThreshold,
        resetTimeoutMs: data.resetTimeoutMs,
        halfOpenMaxAttempts: data.halfOpenMaxAttempts,
      }),
      setCircuitBreakerDbConfig(
        {
          enabled: data.enabled,
          failure_threshold: data.failureThreshold,
          reset_timeout_ms: data.resetTimeoutMs,
          half_open_max_attempts: data.halfOpenMaxAttempts,
        },
        actor.userId,
      ),
    ])

    await writeAudit(actor, {
      action: "failover_circuit_breaker_update",
      targetType: "failover_config",
      targetId: "circuit_breaker",
      details: {
        enabled: data.enabled,
        failureThreshold: data.failureThreshold,
        resetTimeoutMs: data.resetTimeoutMs,
        halfOpenMaxAttempts: data.halfOpenMaxAttempts,
      },
    })

    revalidate()
    return ok({ ok: true })
  } catch (err) {
    console.error("[ACTION] updateCircuitBreakerAction 失败", err)
    return fail("INTERNAL", "熔断配置更新失败")
  }
}

export async function setGlobalLastResortEnabledAction(
  input: SetGlobalLastResortEnabledInput,
): Promise<ActionResult<{ enabled: boolean }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(SetGlobalLastResortEnabledSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await setGlobalLastResortEnabled(data.enabled, actor.userId)

    await writeAudit(actor, {
      action: "failover_global_last_resort_toggle",
      targetType: "failover_config",
      targetId: "global_last_resort",
      details: { enabled: data.enabled },
    })

    revalidate()
    return ok({ enabled: data.enabled })
  } catch (err) {
    console.error("[ACTION] setGlobalLastResortEnabledAction 失败", err)
    return fail("INTERNAL", "全局降级开关更新失败")
  }
}

export async function setGlobalLastResortSlotAction(
  input: SetGlobalLastResortSlotInput,
): Promise<
  ActionResult<{ modelType: ModelType; templateId: string | null }>
> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(SetGlobalLastResortSlotSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await setGlobalLastResort(data.modelType, data.templateId, actor.userId)

    await writeAudit(actor, {
      action: "failover_global_last_resort_set",
      targetType: "failover_config",
      targetId: `global_last_resort:${data.modelType}`,
      details: {
        modelType: data.modelType,
        templateId: data.templateId,
      },
    })

    revalidate()
    return ok({ modelType: data.modelType, templateId: data.templateId })
  } catch (err) {
    console.error("[ACTION] setGlobalLastResortSlotAction 失败", err)
    return fail("INTERNAL", "兜底模型更新失败")
  }
}

export async function resetCircuitAction(
  input: ResetCircuitInput,
): Promise<ActionResult<{ modelName: string | null; deleted: number }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(ResetCircuitSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    if (data.resetAll) {
      const deleted = await resetAllCircuits()
      await writeAudit(actor, {
        action: "failover_circuit_reset_all",
        targetType: "failover_circuit",
        targetId: "*",
        details: { keysDeleted: deleted },
      })
      revalidate()
      return ok({ modelName: null, deleted })
    }

    if (!data.modelName) {
      return fail("VALIDATION", "必须提供模型名称")
    }

    await resetModelCircuit(data.modelName)
    await writeAudit(actor, {
      action: "failover_circuit_reset",
      targetType: "failover_circuit",
      targetId: data.modelName,
    })

    revalidate()
    return ok({ modelName: data.modelName, deleted: 1 })
  } catch (err) {
    console.error("[ACTION] resetCircuitAction 失败", err)
    return fail("INTERNAL", "熔断状态重置失败")
  }
}
