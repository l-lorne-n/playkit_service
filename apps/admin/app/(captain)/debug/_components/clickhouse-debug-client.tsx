"use client"

import * as React from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  InlineSpinner,
} from "@playkit/ui"
import {
  CheckCircle2,
  Database,
  RefreshCw,
  XCircle,
} from "lucide-react"
import { useAction } from "@playkit/console/hooks"
import { runClickhouseDiagnosticsAction } from "../_actions"

function StatusBadge({ ok, label }: { ok: boolean; label?: string }) {
  return ok ? (
    <Badge className="gap-1 bg-green-600 hover:bg-green-600">
      <CheckCircle2 className="h-3 w-3" />
      {label ?? "正常"}
    </Badge>
  ) : (
    <Badge variant="destructive" className="gap-1">
      <XCircle className="h-3 w-3" />
      {label ?? "异常"}
    </Badge>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-mono">{children}</span>
    </div>
  )
}

export function ClickhouseDebugClient() {
  const { run, isPending, result } = useAction(runClickhouseDiagnosticsAction, {
    errorToast: true,
  })

  // 进入页面自动跑一次。
  React.useEffect(() => {
    void run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const data = result?.ok ? result.data : null

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <Database className="h-5 w-5" />
            ClickHouse 连接诊断
          </h1>
          <p className="text-sm text-muted-foreground">
            检测当前 admin 运行环境到 ClickHouse 的配置与连通性（只读，不写入）。
          </p>
        </div>
        <Button onClick={() => void run()} disabled={isPending}>
          {isPending ? (
            <InlineSpinner size="sm" className="mr-2" />
          ) : (
            <RefreshCw className="mr-2 h-4 w-4" />
          )}
          重新检测
        </Button>
      </div>

      {!data && !isPending ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {result && !result.ok ? result.message : "尚无结果"}
          </CardContent>
        </Card>
      ) : null}

      {data ? (
        <>
          {/* 配置 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
                配置
                <StatusBadge
                  ok={data.config.configured}
                  label={data.config.configured ? "已配置" : "未配置"}
                />
              </CardTitle>
              <CardDescription>已脱敏，不含凭据</CardDescription>
            </CardHeader>
            <CardContent className="divide-y">
              <Row label="URL（主机）">{data.config.urlHost ?? "—"}</Row>
              <Row label="数据库">{data.config.database ?? "—"}</Row>
              <Row label="表">{data.config.table}</Row>
              <Row label="用户名">
                <StatusBadge ok={data.config.hasUser} label={data.config.hasUser ? "已设置" : "默认"} />
              </Row>
              <Row label="密码">
                <StatusBadge ok={data.config.hasPassword} label={data.config.hasPassword ? "已设置" : "空"} />
              </Row>
              <Row label="Cloudflare Access 头">
                <StatusBadge
                  ok={data.config.cfAccess}
                  label={data.config.cfAccess ? "已配置" : "未配置"}
                />
              </Row>
            </CardContent>
          </Card>

          {/* 连通性 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
                连通性（SELECT 1）
                <StatusBadge ok={data.ping.ok} label={data.ping.ok ? "连通" : "失败"} />
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y">
              <Row label="延迟">
                {data.ping.latencyMs != null ? `${data.ping.latencyMs} ms` : "—"}
              </Row>
              {data.ping.error ? (
                <div className="pt-2 text-sm text-destructive">
                  <div className="font-medium">错误</div>
                  <pre className="mt-1 whitespace-pre-wrap break-all rounded bg-destructive/10 p-2 text-xs">
                    {data.ping.error}
                  </pre>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* 日志表 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
                日志表
                <StatusBadge ok={data.table.exists} label={data.table.exists ? "存在" : "缺失"} />
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y">
              <Row label="行数">
                {data.table.rowCount != null
                  ? data.table.rowCount.toLocaleString()
                  : "—"}
              </Row>
              <Row label="最新写入时间">{data.table.latestTime ?? "—"}</Row>
              <Row label="该库可见表">
                {data.table.visibleTables == null
                  ? "—"
                  : data.table.visibleTables.length === 0
                    ? "（无 / 当前用户无授权）"
                    : data.table.visibleTables.join("、")}
              </Row>
              {data.table.error ? (
                <div className="pt-2 text-sm text-amber-600">
                  <div className="font-medium">提示</div>
                  <pre className="mt-1 whitespace-pre-wrap break-all rounded bg-amber-500/10 p-2 text-xs">
                    {data.table.error}
                  </pre>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  )
}
