"use server"

import { revalidatePath } from "next/cache"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { isActor, requireActorPlatformRole } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

/**
 * 日志页面目前仅提供刷新入口作为 Server Action。
 * 读数据由 RSC loader 负责。
 * 刷新时记录审计日志，避免未追踪的查看行为。
 */
export async function refreshLogsAction(
  input: { tab: "system" | "admin" | "events" },
): Promise<ActionResult<{ tab: "system" | "admin" | "events" }>> {
  const actor = await requireActorPlatformRole([
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])
  if (!isActor(actor)) return actor

  if (
    input.tab !== "system" &&
    input.tab !== "admin" &&
    input.tab !== "events"
  ) {
    return fail("VALIDATION", "无效的日志类型")
  }

  if (input.tab === "system" && actor.role === "maintainer") {
    return fail("FORBIDDEN", "维护员无权查看系统请求日志")
  }

  try {
    await writeAudit(actor, {
      action: "logs_view",
      targetType: "logs",
      targetId: input.tab,
    })
    revalidatePath("/logs")
    return ok({ tab: input.tab })
  } catch (err) {
    console.error("[ACTION] refreshLogsAction 失败", err)
    return fail("INTERNAL", "刷新失败")
  }
}
