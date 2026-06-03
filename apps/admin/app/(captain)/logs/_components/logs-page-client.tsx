"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  RefreshCw,
} from "lucide-react"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@playkit/ui"
import type { Roles } from "@playkit/auth/types"
import {
  DataTable,
  type DataTableColumn,
  PageToolbar,
} from "@playkit/console/components"
import { useAction } from "@playkit/console/hooks"
import { formatDbTimestamp } from "@/lib/date-utils"
import type {
  AdminActionRow,
  AdminActionsResult,
  LogUserInfo,
  SystemLogRow,
  SystemLogsResult,
} from "../_types"
import { refreshLogsAction } from "../_actions"

type Props = {
  data: SystemLogsResult | AdminActionsResult
  viewerRole: Roles
  canViewSystem: boolean
  games: Array<{ id: string; name: string }>
}

const ALL_SENTINEL = "__all__"

const ADMIN_ACTION_LABELS: Record<string, string> = {
  user_role_update: "修改用户角色",
  user_ban: "封禁用户",
  user_unban: "解封用户",
  wallet_adjust: "调整钱包",
  wallet_activate: "激活钱包",
  wallet_suspend: "停用钱包",
  game_suspend: "暂停游戏",
  game_unsuspend: "恢复游戏",
  game_delete: "删除游戏",
  game_discount_update: "更新折扣",
  game_transfer: "转移游戏",
  user_wallet_adjust: "调整用户余额",
  user_wallet_status: "用户钱包启停",
  org_wallet_adjust: "调整组织余额",
  org_overdraft_update: "更新透支额度",
  registered_client_create: "创建注册客户端",
  registered_client_update: "更新注册客户端",
  registered_client_delete: "删除注册客户端",
  registered_client_regenerate_secret: "重置客户端密钥",
  sdk_version_create: "创建 SDK 版本",
  sdk_version_update: "更新 SDK 版本",
  sdk_version_delete: "删除 SDK 版本",
  sdk_version_publish: "发布 SDK 版本",
  sdk_version_republish: "重新发布 SDK 版本",
  sdk_version_deprecate: "弃用 SDK 版本",
  sdk_version_set_recommended: "设为推荐版本",
  sdk_version_unset_recommended: "取消推荐版本",
  notification_create: "创建通知",
  notification_update: "更新通知",
  notification_delete: "删除通知",
  notification_toggle: "切换通知状态",
  recharge_promotion_create: "创建充值活动",
  recharge_promotion_update: "更新充值活动",
  recharge_promotion_delete: "删除充值活动",
  recharge_promotion_toggle: "切换充值活动",
  gift_type_create: "创建礼物类型",
  gift_type_update: "更新礼物类型",
  gift_type_disable: "禁用礼物类型",
  gift_type_delete: "删除礼物类型",
  gift_code_create: "创建礼品码",
  gift_code_deactivate: "停用礼品码",
  ticket_category_create: "创建工单分类",
  ticket_category_create_defaults: "创建默认工单分类",
  ticket_category_update: "更新工单分类",
  ticket_category_disable: "禁用工单分类",
  ticket_category_delete: "删除工单分类",
  ticket_assign: "指派工单",
  provider_health_reset: "重置 Provider 健康",
  simulation_enable: "开启故障模拟",
  simulation_disable: "关闭故障模拟",
  simulation_clear_all: "清除全部模拟",
  failover_config_update: "更新故障转移配置",
  model_reroute_create: "创建重路由",
  model_reroute_update: "更新重路由",
  model_reroute_delete: "删除重路由",
  model_reroute_toggle: "切换重路由状态",
  model_reroute_activate: "启用重路由",
  model_reroute_deactivate: "停用重路由",
  failover_circuit_breaker_update: "更新熔断配置",
  failover_circuit_reset: "重置单个熔断",
  failover_circuit_reset_all: "重置全部熔断",
  failover_global_last_resort_toggle: "切换全局兜底",
  failover_global_last_resort_set: "设置兜底模型",
  logs_view: "查看日志",
}

const TARGET_TYPE_LABELS: Record<string, string> = {
  user: "用户",
  game: "游戏",
  wallet: "钱包",
  organization: "组织",
  registered_client: "注册客户端",
  sdk_version: "SDK 版本",
  notification: "通知",
  recharge_promotion: "充值活动",
  gift_type: "礼物类型",
  gift_code: "礼品码",
  ticket_category: "工单分类",
  ticket: "工单",
  model_template: "模型模板",
  model_group: "模型分组",
  simulation: "故障模拟",
  model_reroute: "重路由",
  failover_config: "熔断配置",
  failover_circuit: "熔断状态",
  logs: "日志",
}

function renderUser(userId: string, users: Record<string, LogUserInfo>) {
  const info = users[userId]
  const display = info?.displayName ?? userId.slice(0, 12)
  const fallback = display.charAt(0).toUpperCase() || "?"
  return (
    <div className="flex items-center gap-2">
      <Avatar className="h-6 w-6">
        <AvatarImage src={info?.imageUrl ?? undefined} />
        <AvatarFallback className="text-xs">{fallback}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <div className="truncate text-xs font-medium">{display}</div>
        {info?.email ? (
          <div className="truncate text-[10px] text-muted-foreground">
            {info.email}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function stringifyDetails(value: unknown): string {
  if (value == null) return "—"
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function highlightJson(jsonStr: string): React.ReactNode[] {
  // Regex to match JSON tokens: strings, numbers, booleans, null
  const tokenRegex =
    /("(?:\\.|[^"\\])*")\s*:|("(?:\\.|[^"\\])*")|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(\btrue\b|\bfalse\b)|(\bnull\b)/g
  const parts: React.ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(jsonStr)) !== null) {
    // Push text before this match
    if (match.index > lastIndex) {
      parts.push(jsonStr.slice(lastIndex, match.index))
    }

    if (match[1] != null) {
      // Key (string followed by colon)
      parts.push(
        <span key={match.index} className="text-blue-600 dark:text-blue-400">
          {match[1]}
        </span>,
      )
      // Push the colon separator that follows
      const afterKey = jsonStr.slice(
        match.index + match[1].length,
        match.index + match[0].length,
      )
      parts.push(afterKey)
    } else if (match[2] != null) {
      // String value
      parts.push(
        <span key={match.index} className="text-green-600 dark:text-green-400">
          {match[2]}
        </span>,
      )
    } else if (match[3] != null) {
      // Number
      parts.push(
        <span key={match.index} className="text-amber-600 dark:text-amber-400">
          {match[3]}
        </span>,
      )
    } else if (match[4] != null) {
      // Boolean
      parts.push(
        <span key={match.index} className="text-amber-600 dark:text-amber-400">
          {match[4]}
        </span>,
      )
    } else if (match[5] != null) {
      // null
      parts.push(
        <span key={match.index} className="text-muted-foreground">
          {match[5]}
        </span>,
      )
    }

    lastIndex = match.index + match[0].length
  }

  // Push remaining text
  if (lastIndex < jsonStr.length) {
    parts.push(jsonStr.slice(lastIndex))
  }

  return parts
}

function JsonViewer({ value }: { value: unknown }) {
  const text = stringifyDetails(value)
  return (
    <pre className="mt-1 max-h-[50vh] overflow-auto rounded-md border bg-muted/40 p-3 text-xs">
      {text === "—" ? text : highlightJson(text)}
    </pre>
  )
}

export function LogsPageClient({ data, canViewSystem, games }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [searchValue, setSearchValue] = React.useState<string>(
    "search" in data.filters ? data.filters.search : "",
  )
  const [selectedSystem, setSelectedSystem] =
    React.useState<SystemLogRow | null>(null)
  const [selectedAdmin, setSelectedAdmin] =
    React.useState<AdminActionRow | null>(null)

  React.useEffect(() => {
    setSearchValue(data.filters.search)
  }, [data.filters.search])

  const updateSearchParams = React.useCallback(
    (patch: Record<string, string | null>, options?: { resetPage?: boolean }) => {
      const next = new URLSearchParams(searchParams.toString())
      for (const [k, v] of Object.entries(patch)) {
        if (v == null || v === "") next.delete(k)
        else next.set(k, v)
      }
      if (options?.resetPage) next.set("page", "1")
      router.replace(`/logs?${next.toString()}`, { scroll: false })
    },
    [router, searchParams],
  )

  React.useEffect(() => {
    if (searchValue === data.filters.search) return
    const t = setTimeout(() => {
      updateSearchParams({ q: searchValue || null }, { resetPage: true })
    }, 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue])

  const refresh = useAction(refreshLogsAction, { errorToast: true })

  const handleRefresh = () => {
    void refresh.run({ tab: data.tab }).then((r) => {
      if (r.ok) router.refresh()
    })
  }

  const changeTab = (tab: string) => {
    const next = new URLSearchParams(searchParams.toString())
    next.set("tab", tab)
    next.delete("page")
    router.replace(`/logs?${next.toString()}`, { scroll: false })
  }

  const changePage = (nextPage: number) => {
    updateSearchParams({ page: String(nextPage) })
  }

  const systemColumns: DataTableColumn<SystemLogRow>[] = [
    {
      key: "time",
      header: "时间",
      width: "180px",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {formatDbTimestamp(row.createdAt, "zh-CN")}
        </span>
      ),
    },
    {
      key: "user",
      header: "用户",
      width: "220px",
      cell: (row) =>
        data.tab === "system" ? renderUser(row.userId, data.users) : null,
    },
    {
      key: "action",
      header: "操作",
      cell: (row) => (
        <div className="flex flex-col">
          <button
            type="button"
            className="cursor-pointer text-left text-sm font-medium hover:text-primary hover:underline"
            onClick={(e) => {
              e.stopPropagation()
              updateSearchParams(
                { action: row.action },
                { resetPage: true },
              )
            }}
            title="点击按此操作筛选"
          >
            {row.action}
          </button>
          {row.gameId ? (
            <span className="truncate font-mono text-[10px] text-muted-foreground">
              game: {row.gameId.slice(0, 16)}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "ip",
      header: "IP",
      width: "140px",
      cell: (row) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.ipAddress ?? "—"}
        </span>
      ),
    },
    {
      key: "detail",
      header: "",
      width: "60px",
      align: "right",
      cell: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.stopPropagation()
            setSelectedSystem(row)
          }}
          title="查看详情"
        >
          <Eye className="h-4 w-4 text-muted-foreground" />
        </Button>
      ),
    },
  ]

  const adminColumns: DataTableColumn<AdminActionRow>[] = [
    {
      key: "time",
      header: "时间",
      width: "180px",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {formatDbTimestamp(row.createdAt, "zh-CN")}
        </span>
      ),
    },
    {
      key: "admin",
      header: "管理员",
      width: "220px",
      cell: (row) =>
        data.tab === "admin" ? renderUser(row.adminUserId, data.users) : null,
    },
    {
      key: "action",
      header: "操作类型",
      width: "200px",
      cell: (row) => (
        <button
          type="button"
          className="cursor-pointer text-left text-sm font-medium hover:text-primary hover:underline"
          onClick={(e) => {
            e.stopPropagation()
            updateSearchParams(
              { actionType: row.actionType },
              { resetPage: true },
            )
          }}
        >
          {ADMIN_ACTION_LABELS[row.actionType] ?? row.actionType}
        </button>
      ),
    },
    {
      key: "target",
      header: "目标",
      cell: (row) => (
        <div className="flex flex-col">
          <Badge variant="outline" className="w-fit text-xs">
            {TARGET_TYPE_LABELS[row.targetType] ?? row.targetType}
          </Badge>
          <span className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
            {row.targetId}
          </span>
        </div>
      ),
    },
    {
      key: "detail",
      header: "",
      width: "60px",
      align: "right",
      cell: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.stopPropagation()
            setSelectedAdmin(row)
          }}
          title="查看详情"
        >
          <Eye className="h-4 w-4 text-muted-foreground" />
        </Button>
      ),
    },
  ]

  const totalLabel =
    data.tab === "system"
      ? `第 ${(data.page - 1) * data.pageSize + 1}-${(data.page - 1) * data.pageSize + data.rows.length} 条，共 ${data.total} 条`
      : `第 ${(data.page - 1) * data.pageSize + 1}-${(data.page - 1) * data.pageSize + data.rows.length} 条`

  const totalPages =
    data.tab === "system"
      ? Math.max(1, Math.ceil(data.total / data.pageSize))
      : data.rows.length < data.pageSize
        ? data.page
        : data.page + 1

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5" />
                系统日志
              </CardTitle>
              <CardDescription>
                查看系统请求日志与管理员操作审计
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={refresh.isPending}
            >
              {refresh.isPending ? (
                <RefreshCw className="mr-2 h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 h-3 w-3" />
              )}
              刷新
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs value={data.tab} onValueChange={changeTab}>
            <TabsList className={canViewSystem ? "grid w-full grid-cols-2" : undefined}>
              {canViewSystem ? (
                <TabsTrigger value="system">
                  <FileText className="mr-2 h-4 w-4" />
                  系统日志
                </TabsTrigger>
              ) : null}
              <TabsTrigger value="admin">
                <Activity className="mr-2 h-4 w-4" />
                管理员操作
              </TabsTrigger>
            </TabsList>

            <TabsContent value="system" className="space-y-4 pt-4">
              <PageToolbar
                search={searchValue}
                onSearchChange={setSearchValue}
                searchPlaceholder="搜索操作名称、IP、用户 ID……"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={
                      (data.tab === "system" ? data.filters.gameId : "") ||
                      ALL_SENTINEL
                    }
                    onValueChange={(v) =>
                      updateSearchParams(
                        { gameId: v === ALL_SENTINEL ? null : v },
                        { resetPage: true },
                      )
                    }
                  >
                    <SelectTrigger className="h-8 w-44 text-xs">
                      <SelectValue placeholder="按游戏过滤" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_SENTINEL}>全部游戏</SelectItem>
                      {games.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    className="h-8 w-44 text-xs"
                    placeholder="按操作类型过滤"
                    defaultValue={
                      data.tab === "system" ? data.filters.action : ""
                    }
                    onBlur={(e) =>
                      updateSearchParams(
                        { action: e.target.value || null },
                        { resetPage: true },
                      )
                    }
                  />
                  <Input
                    className="h-8 w-44 text-xs"
                    placeholder="按用户 ID 过滤"
                    defaultValue={
                      data.tab === "system" ? data.filters.userId : ""
                    }
                    onBlur={(e) =>
                      updateSearchParams(
                        { userId: e.target.value || null },
                        { resetPage: true },
                      )
                    }
                  />
                  {data.tab === "system" &&
                  (data.filters.gameId ||
                    data.filters.action ||
                    data.filters.userId) ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() =>
                        updateSearchParams(
                          {
                            gameId: null,
                            action: null,
                            userId: null,
                          },
                          { resetPage: true },
                        )
                      }
                    >
                      清除过滤
                    </Button>
                  ) : null}
                </div>
              </PageToolbar>

              {data.tab === "system" ? (
                <>
                  <DataTable
                    columns={systemColumns}
                    rows={data.rows}
                    rowKey={(r) => r.id}
                    emptyTitle="未找到日志记录"
                    emptyDescription="尝试调整筛选条件或检查是否有记录"
                    onRowClick={(row) => setSelectedSystem(row)}
                  />
                  <Pagination
                    page={data.page}
                    totalPages={totalPages}
                    label={totalLabel}
                    onChange={changePage}
                  />
                </>
              ) : null}
            </TabsContent>

            <TabsContent value="admin" className="space-y-4 pt-4">
              <PageToolbar
                search={searchValue}
                onSearchChange={setSearchValue}
                searchPlaceholder="搜索操作类型、目标、详情……"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="h-8 w-44 text-xs"
                    placeholder="按管理员 ID 过滤"
                    defaultValue={
                      data.tab === "admin" ? data.filters.adminUserId : ""
                    }
                    onBlur={(e) =>
                      updateSearchParams(
                        { adminUserId: e.target.value || null },
                        { resetPage: true },
                      )
                    }
                  />
                  <Select
                    value={
                      (data.tab === "admin" ? data.filters.actionType : "") ||
                      ALL_SENTINEL
                    }
                    onValueChange={(v) =>
                      updateSearchParams(
                        { actionType: v === ALL_SENTINEL ? null : v },
                        { resetPage: true },
                      )
                    }
                  >
                    <SelectTrigger className="h-8 w-44 text-xs">
                      <SelectValue placeholder="按操作类型过滤" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_SENTINEL}>全部操作</SelectItem>
                      {Object.entries(ADMIN_ACTION_LABELS).map(([key, label]) => (
                        <SelectItem key={key} value={key}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={
                      (data.tab === "admin" ? data.filters.targetType : "") ||
                      ALL_SENTINEL
                    }
                    onValueChange={(v) =>
                      updateSearchParams(
                        { targetType: v === ALL_SENTINEL ? null : v },
                        { resetPage: true },
                      )
                    }
                  >
                    <SelectTrigger className="h-8 w-44 text-xs">
                      <SelectValue placeholder="按目标类型过滤" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_SENTINEL}>全部目标</SelectItem>
                      {Object.entries(TARGET_TYPE_LABELS).map(([key, label]) => (
                        <SelectItem key={key} value={key}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {data.tab === "admin" &&
                  (data.filters.adminUserId ||
                    data.filters.actionType ||
                    data.filters.targetType) ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() =>
                        updateSearchParams(
                          {
                            adminUserId: null,
                            actionType: null,
                            targetType: null,
                          },
                          { resetPage: true },
                        )
                      }
                    >
                      清除过滤
                    </Button>
                  ) : null}
                </div>
              </PageToolbar>

              {data.tab === "admin" ? (
                <>
                  <DataTable
                    columns={adminColumns}
                    rows={data.rows}
                    rowKey={(r) => r.id}
                    emptyTitle="未找到操作记录"
                    emptyDescription="尝试调整筛选条件"
                    onRowClick={(row) => setSelectedAdmin(row)}
                  />
                  <Pagination
                    page={data.page}
                    totalPages={totalPages}
                    label={totalLabel}
                    onChange={changePage}
                  />
                </>
              ) : null}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <Sheet
        open={selectedSystem != null}
        onOpenChange={(o) => !o && setSelectedSystem(null)}
      >
        <SheetContent className="w-full max-w-xl">
          <SheetHeader>
            <SheetTitle>请求日志详情</SheetTitle>
            <SheetDescription>
              {selectedSystem
                ? formatDbTimestamp(selectedSystem.createdAt, "zh-CN")
                : null}
            </SheetDescription>
          </SheetHeader>
          {selectedSystem ? (
            <div className="mt-4 space-y-3 overflow-y-auto p-1 text-sm">
              <DetailRow label="ID" value={selectedSystem.id} mono />
              <DetailRow label="操作" value={selectedSystem.action} />
              <DetailRow label="用户 ID" value={selectedSystem.userId} mono />
              <DetailRow
                label="游戏 ID"
                value={selectedSystem.gameId ?? "—"}
                mono
              />
              <DetailRow
                label="计费对象"
                value={selectedSystem.billedTo ?? "—"}
                mono
              />
              <DetailRow
                label="计费模式"
                value={selectedSystem.billingMode ?? "—"}
              />
              <DetailRow
                label="IP 地址"
                value={selectedSystem.ipAddress ?? "—"}
                mono
              />
              <DetailRow
                label="User-Agent"
                value={selectedSystem.userAgent ?? "—"}
                mono
              />
              <div>
                <Label className="text-xs text-muted-foreground">详情</Label>
                <JsonViewer value={selectedSystem.details} />
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <Sheet
        open={selectedAdmin != null}
        onOpenChange={(o) => !o && setSelectedAdmin(null)}
      >
        <SheetContent className="w-full max-w-xl">
          <SheetHeader>
            <SheetTitle>管理员操作详情</SheetTitle>
            <SheetDescription>
              {selectedAdmin
                ? formatDbTimestamp(selectedAdmin.createdAt, "zh-CN")
                : null}
            </SheetDescription>
          </SheetHeader>
          {selectedAdmin ? (
            <div className="mt-4 space-y-3 overflow-y-auto p-1 text-sm">
              <DetailRow label="ID" value={selectedAdmin.id} mono />
              <DetailRow
                label="操作类型"
                value={
                  ADMIN_ACTION_LABELS[selectedAdmin.actionType] ??
                  selectedAdmin.actionType
                }
              />
              <DetailRow
                label="目标类型"
                value={
                  TARGET_TYPE_LABELS[selectedAdmin.targetType] ??
                  selectedAdmin.targetType
                }
              />
              <DetailRow label="目标 ID" value={selectedAdmin.targetId} mono />
              <DetailRow
                label="管理员 ID"
                value={selectedAdmin.adminUserId}
                mono
              />
              <div>
                <Label className="text-xs text-muted-foreground">详情</Label>
                <JsonViewer value={selectedAdmin.details} />
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}

function DetailRow({
  label,
  value,
  mono,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
      <span
        className={
          mono
            ? "break-all text-right font-mono text-xs"
            : "text-right text-sm"
        }
      >
        {value}
      </span>
    </div>
  )
}

function Pagination({
  page,
  totalPages,
  label,
  onChange,
}: {
  page: number
  totalPages: number
  label: string
  onChange: (p: number) => void
}) {
  return (
    <div className="flex items-center justify-between pt-3 text-sm text-muted-foreground">
      <div>{label}</div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
          上一页
        </Button>
        <span className="text-xs">
          第 {page} / {totalPages} 页
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          下一页
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
