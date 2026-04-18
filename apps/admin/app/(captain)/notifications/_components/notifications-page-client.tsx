"use client"

import * as React from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@playkit/ui"
import {
  AlertTriangle,
  Bell,
  Edit2,
  Info,
  Plus,
  Power,
  Trash2,
} from "lucide-react"
import {
  Select as UISelect,
  SelectContent as UISelectContent,
  SelectItem as UISelectItem,
  SelectTrigger as UISelectTrigger,
  SelectValue as UISelectValue,
} from "@playkit/ui"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  DataTablePagination,
  PageToolbar,
} from "@playkit/console/components"
import { useTableState } from "@playkit/console/hooks"
import { formatDbTimestamp } from "@/lib/date-utils"
import { getLocalizedText } from "@/lib/i18n-utils"
import type { GameOption, ModelOption, NotificationRow, NotificationType } from "../_types"
import {
  deleteNotificationAction,
  toggleNotificationAction,
} from "../_actions"
import type { ToggleNotificationInput } from "../_schemas"
import { NotificationFormDialog } from "./notification-form-dialog"

type Props = {
  rows: NotificationRow[]
  total: number
  page: number
  pageSize: number
  games: GameOption[]
  models: ModelOption[]
}

function typeIcon(type: NotificationType) {
  if (type === "error") return <AlertTriangle className="w-4 h-4 text-red-500" />
  if (type === "warning") return <Bell className="w-4 h-4 text-yellow-500" />
  return <Info className="w-4 h-4 text-blue-500" />
}

function typeLabel(type: NotificationType) {
  if (type === "error") return "错误"
  if (type === "warning") return "警告"
  return "信息"
}

export function NotificationsPageClient({
  rows,
  total,
  page,
  pageSize,
  games,
  models,
}: Props) {
  const { update } = useTableState({ page, pageSize })
  const [search, setSearch] = React.useState("")
  const [typeFilter, setTypeFilter] = React.useState("")
  const [activeFilter, setActiveFilter] = React.useState("")
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<NotificationRow | null>(null)
  const [toggleTarget, setToggleTarget] = React.useState<NotificationRow | null>(
    null,
  )
  const [deleteTarget, setDeleteTarget] = React.useState<NotificationRow | null>(
    null,
  )

  const filtered = React.useMemo(() => {
    let result = rows
    if (search) {
      const q = search.toLowerCase()
      result = result.filter(
        (r) =>
          getLocalizedText(r.title, "zh-CN").toLowerCase().includes(q) ||
          getLocalizedText(r.message, "zh-CN").toLowerCase().includes(q),
      )
    }
    if (typeFilter && typeFilter !== "all") {
      result = result.filter((r) => r.type === typeFilter)
    }
    if (activeFilter === "active") {
      result = result.filter((r) => r.isActive)
    } else if (activeFilter === "inactive") {
      result = result.filter((r) => !r.isActive)
    }
    return result
  }, [rows, search, typeFilter, activeFilter])

  const columns: DataTableColumn<NotificationRow>[] = [
    {
      key: "title",
      header: "标题",
      cell: (row) => (
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            {typeIcon(row.type)}
            <span className="font-medium">
              {getLocalizedText(row.title, "zh-CN") || "—"}
            </span>
          </div>
          <span className="mt-1 line-clamp-2 text-xs text-muted-foreground">
            {getLocalizedText(row.message, "zh-CN")}
          </span>
        </div>
      ),
    },
    {
      key: "type",
      header: "类型",
      width: "100px",
      cell: (row) => <Badge variant="outline">{typeLabel(row.type)}</Badge>,
    },
    {
      key: "status",
      header: "状态",
      width: "100px",
      cell: (row) =>
        row.isActive ? (
          <Badge>已激活</Badge>
        ) : (
          <Badge variant="secondary">未激活</Badge>
        ),
    },
    {
      key: "conditions",
      header: "条件",
      width: "180px",
      cell: (row) => {
        const c = row.conditions ?? {}
        const chips: string[] = []
        if (c.model_names?.length)
          chips.push(`模型 ${c.model_names.length}`)
        if (c.game_ids?.length) chips.push(`游戏 ${c.game_ids.length}`)
        if (c.developer_ids?.length)
          chips.push(`开发者 ${c.developer_ids.length}`)
        if (c.time_range?.start || c.time_range?.end) chips.push("时间范围")
        return (
          <span className="text-xs text-muted-foreground">
            {chips.length > 0 ? chips.join(" · ") : "全量"}
          </span>
        )
      },
    },
    {
      key: "createdAt",
      header: "创建时间",
      width: "170px",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {formatDbTimestamp(row.createdAt, "zh-CN")}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      width: "160px",
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            title={row.isActive ? "停用" : "启用"}
            onClick={(e) => {
              e.stopPropagation()
              setToggleTarget(row)
            }}
          >
            <Power className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="编辑"
            onClick={(e) => {
              e.stopPropagation()
              setEditing(row)
              setDialogOpen(true)
            }}
          >
            <Edit2 className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="删除"
            onClick={(e) => {
              e.stopPropagation()
              setDeleteTarget(row)
            }}
          >
            <Trash2 className="w-4 h-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>系统通知</CardTitle>
        <Button
          size="sm"
          onClick={() => {
            setEditing(null)
            setDialogOpen(true)
          }}
        >
          <Plus className="w-4 h-4 mr-1" />
          创建通知
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <PageToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="搜索标题或内容……"
        >
          <UISelect value={typeFilter} onValueChange={setTypeFilter}>
            <UISelectTrigger className="w-[120px]">
              <UISelectValue placeholder="全部类型" />
            </UISelectTrigger>
            <UISelectContent>
              <UISelectItem value="all">全部类型</UISelectItem>
              <UISelectItem value="info">信息</UISelectItem>
              <UISelectItem value="warning">警告</UISelectItem>
              <UISelectItem value="error">错误</UISelectItem>
            </UISelectContent>
          </UISelect>
          <UISelect value={activeFilter} onValueChange={setActiveFilter}>
            <UISelectTrigger className="w-[120px]">
              <UISelectValue placeholder="全部状态" />
            </UISelectTrigger>
            <UISelectContent>
              <UISelectItem value="all">全部状态</UISelectItem>
              <UISelectItem value="active">已激活</UISelectItem>
              <UISelectItem value="inactive">未激活</UISelectItem>
            </UISelectContent>
          </UISelect>
        </PageToolbar>
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(r) => r.id}
          emptyTitle="暂无通知"
          emptyDescription="点击右上角创建第一条系统通知。"
        />
        <DataTablePagination
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={(p) => update({ page: p })}
        />
      </CardContent>

      {dialogOpen ? (
        <NotificationFormDialog
          open={dialogOpen}
          onOpenChange={(o) => {
            setDialogOpen(o)
            if (!o) setEditing(null)
          }}
          editing={editing}
          games={games}
          models={models}
        />
      ) : null}

      {toggleTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setToggleTarget(null)}
          title={toggleTarget.isActive ? "停用通知" : "启用通知"}
          description={
            <p>
              确定要{toggleTarget.isActive ? "停用" : "启用"}{" "}
              <strong>
                {getLocalizedText(toggleTarget.title, "zh-CN") || toggleTarget.id}
              </strong>{" "}
              吗？
            </p>
          }
          confirmLabel={toggleTarget.isActive ? "确认停用" : "确认启用"}
          variant={toggleTarget.isActive ? "destructive" : "default"}
          successToast="状态已更新"
          action={() =>
            toggleNotificationAction({
              id: toggleTarget.id,
            } satisfies ToggleNotificationInput)
          }
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          title="删除通知"
          variant="destructive"
          description={
            <p>
              此操作不可撤销。确定删除{" "}
              <strong>
                {getLocalizedText(deleteTarget.title, "zh-CN") || deleteTarget.id}
              </strong>
              ？
            </p>
          }
          confirmLabel="确认删除"
          successToast="通知已删除"
          action={() => deleteNotificationAction({ id: deleteTarget.id })}
        />
      ) : null}
    </Card>
  )
}
