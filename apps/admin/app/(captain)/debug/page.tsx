import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { ClickhouseDebugClient } from "./_components/clickhouse-debug-client"

export const metadata: Metadata = { title: "连接诊断 · Playkit 管理控制台" }

export default async function DebugPage() {
  await requirePlatformRole(["administrator", "super_admin", "creator"])
  return <ClickhouseDebugClient />
}
