"use server"

import {
  runClickhouseDiagnostics,
  type ClickhouseDiagnostics,
} from "@playkit/db"
import {
  fail,
  ok,
  isActor,
  requireActorPlatformRole,
  type ActionResult,
} from "@playkit/console/server"

const MANAGERS = ["administrator", "super_admin", "creator"] as const

/**
 * 运行 ClickHouse 连接自检（脱敏配置 + SELECT 1 连通性 + 日志表存在/行数）。
 * 只读、无副作用，不写审计。
 */
export async function runClickhouseDiagnosticsAction(): Promise<
  ActionResult<ClickhouseDiagnostics>
> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  try {
    return ok(await runClickhouseDiagnostics())
  } catch (err) {
    console.error("[ACTION] runClickhouseDiagnosticsAction 失败", err)
    return fail("INTERNAL", "诊断执行失败")
  }
}
