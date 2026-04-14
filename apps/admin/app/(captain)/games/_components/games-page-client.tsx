"use client"

import * as React from "react"
import {
  AlertTriangle,
  PauseCircle,
  PlayCircle,
  Trash2,
} from "lucide-react"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
} from "@playkit/ui"
import type { Roles } from "@playkit/auth/types"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  DataTablePagination,
  PageToolbar,
} from "@/components/primitives"
import { useTableState } from "@/hooks/use-table-state"
import { formatDbTimestamp } from "@/lib/date-utils"
import type { GameRow } from "../_types"
import { deleteGameAction, toggleSuspendGame } from "../_actions"

type Props = {
  rows: GameRow[]
  total: number
  page: number
  pageSize: number
  search: string
  viewerRole: Roles
}

export function GamesPageClient({
  rows,
  total,
  page,
  pageSize,
  search,
  viewerRole,
}: Props) {
  const { update } = useTableState({ page, pageSize, search })
  const [searchValue, setSearchValue] = React.useState(search)
  const [suspendTarget, setSuspendTarget] = React.useState<GameRow | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<GameRow | null>(null)

  const canDelete = viewerRole === "administrator" || viewerRole === "creator"

  React.useEffect(() => setSearchValue(search), [search])
  React.useEffect(() => {
    if (searchValue === search) return
    const t = setTimeout(() => update({ search: searchValue, page: 1 }), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue])

  const columns: DataTableColumn<GameRow>[] = [
    {
      key: "name",
      header: "游戏",
      cell: (row) => (
        <div className="flex flex-col">
          <span className="font-medium">{row.name}</span>
          <span className="font-mono text-xs text-muted-foreground">
            {row.id.slice(0, 8)}…
          </span>
        </div>
      ),
    },
    {
      key: "owner",
      header: "开发者",
      cell: (row) => (
        <div className="flex items-center gap-2">
          <Avatar className="h-7 w-7">
            <AvatarImage src={row.ownerImage ?? undefined} />
            <AvatarFallback>
              {row.ownerDisplay.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="truncate text-sm">{row.ownerDisplay}</div>
            {row.ownerEmail ? (
              <div className="truncate text-xs text-muted-foreground">
                {row.ownerEmail}
              </div>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "状态",
      width: "140px",
      cell: (row) => {
        if (row.isSuspended)
          return <Badge variant="destructive">已暂停</Badge>
        if (row.isHosted) return <Badge variant="secondary">已托管</Badge>
        return <Badge variant="outline">正常</Badge>
      },
    },
    {
      key: "discount",
      header: "折扣率",
      width: "100px",
      align: "right",
      cell: (row) => (
        <span
          className={cn(
            "tabular-nums text-sm",
            row.discountRate < 1 ? "font-medium text-primary" : "",
          )}
        >
          {(row.discountRate * 100).toFixed(0)}%
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "创建时间",
      width: "180px",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.createdAt ? formatDbTimestamp(row.createdAt) : "—"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      width: "140px",
      align: "right",
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              setSuspendTarget(row)
            }}
            title={row.isSuspended ? "解除暂停" : "暂停游戏"}
          >
            {row.isSuspended ? (
              <PlayCircle className="h-4 w-4 text-green-600" />
            ) : (
              <PauseCircle className="h-4 w-4 text-amber-600" />
            )}
          </Button>
          {canDelete ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation()
                setDeleteTarget(row)
              }}
              title="删除游戏"
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle>游戏管理</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <PageToolbar
          search={searchValue}
          onSearchChange={setSearchValue}
          searchPlaceholder="按名称、开发者 ID 搜索……"
        />
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyTitle="没有匹配的游戏"
        />
        <DataTablePagination
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={(p) => update({ page: p })}
        />
      </CardContent>

      {suspendTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setSuspendTarget(null)}
          title={suspendTarget.isSuspended ? "解除暂停" : "暂停游戏"}
          variant={suspendTarget.isSuspended ? "default" : "destructive"}
          description={
            <p>
              确定要{suspendTarget.isSuspended ? "解除暂停" : "暂停"}游戏{" "}
              <strong>{suspendTarget.name}</strong> 吗？
            </p>
          }
          confirmLabel={suspendTarget.isSuspended ? "确认解除" : "确认暂停"}
          action={() =>
            toggleSuspendGame({
              gameId: suspendTarget.id,
              suspended: !suspendTarget.isSuspended,
              reason: "",
            })
          }
          successToast={
            suspendTarget.isSuspended ? "已解除暂停" : "游戏已暂停"
          }
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          title="删除游戏"
          variant="destructive"
          description={
            <div className="space-y-2 text-sm">
              <p className="flex items-center gap-1 text-destructive">
                <AlertTriangle className="h-4 w-4" />
                此操作不可撤销
              </p>
              <p>
                即将删除游戏 <strong>{deleteTarget.name}</strong>
                （软删除），相关的 API Key 会被停用。
              </p>
            </div>
          }
          confirmLabel="确认删除"
          action={() => deleteGameAction({ gameId: deleteTarget.id })}
          successToast="游戏已删除"
        />
      ) : null}
    </Card>
  )
}
