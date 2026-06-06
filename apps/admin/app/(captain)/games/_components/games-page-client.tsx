"use client"

import * as React from "react"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowLeftRight,
  PauseCircle,
  Pencil,
  PlayCircle,
  Server,
  ServerOff,
  Trash2,
} from "lucide-react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogBody,
  InlineSpinner,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@playkit/ui"
import type { Roles } from "@playkit/auth/types"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  DataTablePagination,
  PageToolbar,
} from "@playkit/console/components"
import { useTableState, useAction, useDebouncedSearch } from "@playkit/console/hooks"
import { formatDbTimestamp } from "@/lib/date-utils"
import type { GameRow } from "../_types"
import {
  deleteGameAction,
  toggleSuspendGame,
  toggleHostGame,
  transferGameAction,
  updateDiscountAction,
} from "../_actions"
import { UserPicker } from "@/components/shared/user-picker"
import { UserChip } from "@/components/shared/user-chip"
import { OrgChip } from "@/components/shared/org-chip"
import type { UserSearchRow } from "@/app/(captain)/users/_types"

type GameStatus = "all" | "active" | "suspended" | "hosted"

const STATUS_OPTIONS: { value: GameStatus; label: string }[] = [
  { value: "all", label: "全部状态" },
  { value: "active", label: "正常" },
  { value: "suspended", label: "已暂停" },
  { value: "hosted", label: "已托管" },
]

type Props = {
  rows: GameRow[]
  total: number
  page: number
  pageSize: number
  search: string
  status: GameStatus
  viewerRole: Roles
}

export function GamesPageClient({
  rows,
  total,
  page,
  pageSize,
  search,
  status,
  viewerRole,
}: Props) {
  const { update } = useTableState({ page, pageSize, search })
  const [searchValue, setSearchValue] = useDebouncedSearch(search, update)
  const [suspendTarget, setSuspendTarget] = React.useState<GameRow | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<GameRow | null>(null)
  const [discountTarget, setDiscountTarget] = React.useState<GameRow | null>(null)
  const [discountValue, setDiscountValue] = React.useState("")
  const [suspendReason, setSuspendReason] = React.useState("")
  const [suspendReasonTouched, setSuspendReasonTouched] = React.useState(false)
  const [hostTarget, setHostTarget] = React.useState<GameRow | null>(null)
  const [hostReason, setHostReason] = React.useState("")
  const [unhostTarget, setUnhostTarget] = React.useState<GameRow | null>(null)
  const [transferTarget, setTransferTarget] = React.useState<GameRow | null>(
    null,
  )
  const [transferUser, setTransferUser] = React.useState<UserSearchRow | null>(
    null,
  )
  const [transferReason, setTransferReason] = React.useState("")

  const discountAction = useAction(updateDiscountAction, {
    successToast: "折扣率已更新",
    onSuccess: () => setDiscountTarget(null),
  })
  const suspendAction = useAction(toggleSuspendGame, {
    successToast: "游戏已暂停",
    onSuccess: () => setSuspendTarget(null),
  })
  const hostAction = useAction(toggleHostGame, {
    successToast: "已更新托管状态",
    onSuccess: () => {
      setHostTarget(null)
      setHostReason("")
    },
  })
  const transferAction = useAction(transferGameAction, {
    successToast: "游戏已转移",
    onSuccess: () => {
      setTransferTarget(null)
      setTransferUser(null)
      setTransferReason("")
    },
  })

  const canDelete = viewerRole === "administrator" || viewerRole === "creator"


  const columns: DataTableColumn<GameRow>[] = [
    {
      key: "name",
      header: "游戏",
      cell: (row) => (
        <Link
          href={`/games/${row.id}`}
          className="flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="font-medium hover:text-primary hover:underline">
            {row.name}
          </span>
          <span className="font-mono text-xs text-muted-foreground">
            {row.id.slice(0, 8)}…
          </span>
        </Link>
      ),
    },
    {
      key: "owner",
      header: "开发者",
      cell: (row) => (
        <div className="min-w-0">
          {row.ownerType === "org" ? (
            <OrgChip
              orgId={row.userId}
              name={row.ownerDisplay}
              imageUrl={row.ownerImage}
            />
          ) : (
            <UserChip
              userId={row.userId}
              name={row.ownerDisplay}
              imageUrl={row.ownerImage}
            />
          )}
          {row.ownerEmail ? (
            <div className="truncate pt-0.5 text-xs text-muted-foreground">
              {row.ownerEmail}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "状态",
      width: "140px",
      cell: (row: GameRow) => {
        if (row.isSuspended)
          return (
            <div>
              <Badge variant="destructive">已暂停</Badge>
              {row.suspensionReason ? (
                <p
                  className="mt-0.5 text-[11px] text-muted-foreground line-clamp-1"
                  title={row.suspensionReason}
                >
                  {row.suspensionReason}
                </p>
              ) : null}
            </div>
          )
        if (row.isHosted) return <Badge variant="secondary">已托管</Badge>
        return <Badge variant="outline">正常</Badge>
      },
    },
    {
      key: "discount",
      header: "折扣率",
      width: "100px",
      align: "right",
      cell: (row: GameRow) => (
        <Popover
          open={discountTarget?.id === row.id}
          onOpenChange={(o) => {
            if (o) {
              setDiscountTarget(row)
              setDiscountValue(String(row.discountRate))
            } else {
              setDiscountTarget(null)
            }
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                "group inline-flex items-center gap-1 rounded px-1 -mx-1 tabular-nums text-sm hover:bg-muted transition-colors",
                row.discountRate < 1 ? "font-medium text-primary" : "",
              )}
              title="编辑折扣率"
            >
              {(row.discountRate * 100).toFixed(0)}%
              <Pencil className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-50" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            className="w-56 space-y-3"
            align="end"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-medium">编辑折扣率</p>
            <Input
              type="number"
              step="0.01"
              min="0"
              max="1"
              placeholder="0 ~ 1"
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDiscountTarget(null)}
              >
                取消
              </Button>
              <Button
                size="sm"
                disabled={discountAction.isPending}
                onClick={() =>
                  discountAction.run({
                    gameId: row.id,
                    discountRate: Number(discountValue),
                  })
                }
              >
                {discountAction.isPending ? (
                  <InlineSpinner size="sm" className="mr-1" />
                ) : null}
                保存
              </Button>
            </div>
          </PopoverContent>
        </Popover>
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
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              if (row.isHosted) setUnhostTarget(row)
              else setHostTarget(row)
            }}
            title={row.isHosted ? "取消托管" : "托管游戏"}
          >
            {row.isHosted ? (
              <ServerOff className="h-4 w-4 text-blue-600" />
            ) : (
              <Server className="h-4 w-4 text-muted-foreground" />
            )}
          </Button>
          {canDelete ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation()
                setTransferTarget(row)
                setTransferUser(null)
                setTransferReason("")
              }}
              title="转移游戏"
            >
              <ArrowLeftRight className="h-4 w-4 text-muted-foreground" />
            </Button>
          ) : null}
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
          right={
            <Select
              value={status}
              onValueChange={(v) =>
                update({ filters: { status: v === "all" ? null : v } })
              }
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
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

      {suspendTarget?.isSuspended ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setSuspendTarget(null)}
          title="解除暂停"
          variant="default"
          description={
            <p>
              确定要解除暂停游戏 <strong>{suspendTarget.name}</strong> 吗？
            </p>
          }
          confirmLabel="确认解除"
          action={() =>
            toggleSuspendGame({
              gameId: suspendTarget.id,
              suspended: false,
              reason: "",
            })
          }
          successToast="已解除暂停"
        />
      ) : null}

      {suspendTarget && !suspendTarget.isSuspended ? (
        <Dialog
          open
          onOpenChange={(o) => {
            if (!o && !suspendAction.isPending) {
              setSuspendTarget(null)
              setSuspendReason("")
              setSuspendReasonTouched(false)
            }
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>暂停游戏</DialogTitle>
              <DialogDescription>
                即将暂停游戏 <strong>{suspendTarget.name}</strong>
                ，请填写暂停原因。
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <Textarea
                placeholder="请输入暂停原因（必填）"
                rows={3}
                maxLength={500}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                onBlur={() => setSuspendReasonTouched(true)}
              />
              {suspendReasonTouched && suspendReason.trim().length < 1 ? (
                <p className="text-sm text-destructive">请输入暂停原因</p>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground text-right">
                  {suspendReason.length}/500
                </p>
              )}
            </DialogBody>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                variant="outline"
                disabled={suspendAction.isPending}
                onClick={() => {
                  setSuspendTarget(null)
                  setSuspendReason("")
                  setSuspendReasonTouched(false)
                }}
              >
                取消
              </Button>
              <Button
                variant="destructive"
                disabled={
                  suspendAction.isPending || suspendReason.trim().length < 1
                }
                onClick={() =>
                  suspendAction.run({
                    gameId: suspendTarget.id,
                    suspended: true,
                    reason: suspendReason.trim(),
                  })
                }
              >
                {suspendAction.isPending ? (
                  <InlineSpinner size="sm" className="mr-1" />
                ) : null}
                确认暂停
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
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

      {unhostTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setUnhostTarget(null)}
          title="取消托管"
          description={
            <p>
              确定要取消托管 <strong>{unhostTarget.name}</strong> 吗？
            </p>
          }
          confirmLabel="确认取消托管"
          action={() =>
            toggleHostGame({ gameId: unhostTarget.id, hosted: false, reason: "" })
          }
          successToast="已取消托管"
        />
      ) : null}

      {transferTarget ? (
        <Dialog
          open
          onOpenChange={(o) => {
            if (!o && !transferAction.isPending) {
              setTransferTarget(null)
              setTransferUser(null)
              setTransferReason("")
            }
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>转移游戏</DialogTitle>
              <DialogDescription>
                将 <strong>{transferTarget.name}</strong> 转移给另一个用户。当前所有者：
                <span className="font-mono">{transferTarget.ownerDisplay}</span>
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-3">
              <UserPicker
                selected={transferUser}
                onSelect={setTransferUser}
                excludeId={transferTarget.userId}
              />
              <Textarea
                placeholder="转移原因（可选）"
                rows={2}
                maxLength={500}
                value={transferReason}
                onChange={(e) => setTransferReason(e.target.value)}
              />
            </DialogBody>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                variant="outline"
                disabled={transferAction.isPending}
                onClick={() => {
                  setTransferTarget(null)
                  setTransferUser(null)
                  setTransferReason("")
                }}
              >
                取消
              </Button>
              <Button
                disabled={transferAction.isPending || !transferUser}
                onClick={() =>
                  transferUser &&
                  transferAction.run({
                    gameId: transferTarget.id,
                    toUserId: transferUser.id,
                    reason: transferReason.trim(),
                  })
                }
              >
                {transferAction.isPending ? (
                  <InlineSpinner size="sm" className="mr-1" />
                ) : null}
                确认转移
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {hostTarget ? (
        <Dialog
          open
          onOpenChange={(o) => {
            if (!o && !hostAction.isPending) {
              setHostTarget(null)
              setHostReason("")
            }
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>托管游戏</DialogTitle>
              <DialogDescription>
                即将由平台托管游戏 <strong>{hostTarget.name}</strong>，可填写托管原因（可选）。
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <Textarea
                placeholder="托管原因（可选）"
                rows={3}
                maxLength={500}
                value={hostReason}
                onChange={(e) => setHostReason(e.target.value)}
              />
            </DialogBody>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                variant="outline"
                disabled={hostAction.isPending}
                onClick={() => {
                  setHostTarget(null)
                  setHostReason("")
                }}
              >
                取消
              </Button>
              <Button
                disabled={hostAction.isPending}
                onClick={() =>
                  hostAction.run({
                    gameId: hostTarget.id,
                    hosted: true,
                    reason: hostReason.trim(),
                  })
                }
              >
                {hostAction.isPending ? (
                  <InlineSpinner size="sm" className="mr-1" />
                ) : null}
                确认托管
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </Card>
  )
}
