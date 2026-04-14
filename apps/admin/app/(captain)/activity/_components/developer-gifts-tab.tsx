"use client"

import * as React from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@playkit/ui"
import {
  Calendar,
  DollarSign,
  Edit,
  Eye,
  Gift,
  Plus,
  Trash2,
  Users,
} from "lucide-react"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  PageToolbar,
} from "@/components/primitives"
import { formatDbDate, formatDbTimestamp } from "@/lib/date-utils"
import { getLocalizedText } from "@/lib/i18n-utils"
import { deleteDeveloperGiftTypeAction } from "../_actions"
import type {
  DeveloperGiftClaimRow,
  DeveloperGiftTypeRow,
  GiftType,
} from "../_types"
import { DeveloperGiftFormDialog } from "./developer-gift-form-dialog"

type Props = {
  giftTypes: DeveloperGiftTypeRow[]
  claims: DeveloperGiftClaimRow[]
}

const GIFT_TYPE_LABEL: Record<GiftType, string> = {
  balance: "余额",
  credits: "积分",
  features: "功能",
}

const STATUS_LABEL: Record<string, string> = {
  claimed: "已领取",
  processed: "已处理",
  failed: "失败",
}

export function DeveloperGiftsTab({ giftTypes, claims }: Props) {
  const [search, setSearch] = React.useState("")
  const [editing, setEditing] = React.useState<DeveloperGiftTypeRow | null>(null)
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [deleteTarget, setDeleteTarget] =
    React.useState<DeveloperGiftTypeRow | null>(null)
  const [claimsOpen, setClaimsOpen] = React.useState(false)

  const filtered = React.useMemo(() => {
    if (!search.trim()) return giftTypes
    const q = search.trim().toLowerCase()
    return giftTypes.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.displayName.toLowerCase().includes(q),
    )
  }, [giftTypes, search])

  const stats = React.useMemo(() => {
    const pending = claims.filter((c) => c.status === "claimed").length
    const dispensed = claims
      .filter((c) => c.status === "processed")
      .reduce((sum, c) => sum + Number(c.amountClaimed || 0), 0)
    return {
      typesCount: giftTypes.length,
      claimsCount: claims.length,
      pending,
      dispensed,
    }
  }, [giftTypes, claims])

  const columns: DataTableColumn<DeveloperGiftTypeRow>[] = [
    {
      key: "name",
      header: "名称",
      cell: (row) => (
        <div>
          <div className="font-medium">
            {getLocalizedText(row.displayName, "zh-CN") || row.name}
          </div>
          <div className="text-xs text-muted-foreground">{row.name}</div>
          {row.description ? (
            <div className="mt-1 text-xs text-muted-foreground line-clamp-2">
              {getLocalizedText(row.description, "zh-CN")}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "type",
      header: "类型",
      width: "100px",
      cell: (row) => <Badge>{GIFT_TYPE_LABEL[row.giftType]}</Badge>,
    },
    {
      key: "amount",
      header: "金额/数量",
      width: "120px",
      cell: (row) =>
        row.giftType === "balance"
          ? `¥${Number(row.amount || 0).toFixed(2)}`
          : row.amount,
    },
    {
      key: "status",
      header: "状态",
      width: "100px",
      cell: (row) =>
        row.isActive ? (
          <Badge>启用</Badge>
        ) : (
          <Badge variant="secondary">禁用</Badge>
        ),
    },
    {
      key: "auto",
      header: "自动领取",
      width: "100px",
      cell: (row) =>
        row.autoClaim ? (
          <Badge>是</Badge>
        ) : (
          <Badge variant="outline">否</Badge>
        ),
    },
    {
      key: "createdAt",
      header: "创建时间",
      width: "160px",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {formatDbDate(row.createdAt, "zh-CN")}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      width: "120px",
      align: "right",
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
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
            <Edit className="h-4 w-4" />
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
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatBlock
          icon={<Gift className="h-5 w-5 text-primary" />}
          label="礼物类型"
          value={stats.typesCount}
        />
        <StatBlock
          icon={<Users className="h-5 w-5 text-green-600" />}
          label="总领取数"
          value={stats.claimsCount}
        />
        <StatBlock
          icon={<Calendar className="h-5 w-5 text-yellow-600" />}
          label="待处理"
          value={stats.pending}
        />
        <StatBlock
          icon={<DollarSign className="h-5 w-5 text-sky-600" />}
          label="已发放金额"
          value={`¥${stats.dispensed.toFixed(2)}`}
        />
      </div>

      <Card>
        <CardContent className="space-y-4 p-4">
          <PageToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="按名称搜索……"
            right={
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setClaimsOpen(true)}
                >
                  <Eye className="mr-2 h-4 w-4" />
                  领取记录
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setEditing(null)
                    setDialogOpen(true)
                  }}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  创建礼物
                </Button>
              </>
            }
          />
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(r) => r.id}
            emptyTitle="暂无礼物类型"
          />
        </CardContent>
      </Card>

      {dialogOpen ? (
        <DeveloperGiftFormDialog
          open={dialogOpen}
          onOpenChange={(o) => {
            setDialogOpen(o)
            if (!o) setEditing(null)
          }}
          editing={editing}
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          title="删除礼物类型"
          description={
            <p>
              确定要删除 <strong>{deleteTarget.displayName}</strong> 吗？
              若已有用户领取记录，将自动改为停用。
            </p>
          }
          variant="destructive"
          confirmLabel="确认"
          successToast="操作成功"
          action={() =>
            deleteDeveloperGiftTypeAction({ id: deleteTarget.id })
          }
        />
      ) : null}

      <Dialog open={claimsOpen} onOpenChange={setClaimsOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>礼物领取记录</DialogTitle>
            <DialogDescription>
              最近的 {claims.length} 条领取记录。
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="rounded-md border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/30 text-left">
                    <th className="px-3 py-2">用户</th>
                    <th className="px-3 py-2">礼物</th>
                    <th className="px-3 py-2">金额</th>
                    <th className="px-3 py-2">状态</th>
                    <th className="px-3 py-2">领取时间</th>
                    <th className="px-3 py-2">处理时间</th>
                  </tr>
                </thead>
                <tbody>
                  {claims.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-3 py-8 text-center text-muted-foreground"
                      >
                        暂无领取记录
                      </td>
                    </tr>
                  ) : (
                    claims.map((c) => (
                      <tr key={c.id} className="border-b last:border-0">
                        <td className="px-3 py-2">
                          <code className="text-xs">{c.userId.slice(0, 12)}…</code>
                        </td>
                        <td className="px-3 py-2">
                          <div className="text-sm font-medium">
                            {c.giftTypeDisplayName}
                          </div>
                          <Badge variant="outline">
                            {GIFT_TYPE_LABEL[c.giftTypeKind]}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          {c.giftTypeKind === "balance"
                            ? `¥${c.amountClaimed.toFixed(2)}`
                            : c.amountClaimed}
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant="outline">
                            {STATUS_LABEL[c.status] ?? c.status}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-xs text-muted-foreground">
                          {formatDbTimestamp(c.claimedAt, "zh-CN")}
                        </td>
                        <td className="px-3 py-2 text-xs text-muted-foreground">
                          {c.processedAt
                            ? formatDbTimestamp(c.processedAt, "zh-CN")
                            : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function StatBlock({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: React.ReactNode
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
          {icon}
        </div>
        <div>
          <div className="text-xs text-muted-foreground">{label}</div>
          <div className="text-xl font-bold">{value}</div>
        </div>
      </CardContent>
    </Card>
  )
}
