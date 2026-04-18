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
  Copy,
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
} from "@playkit/console/components"
import { toast } from "sonner"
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

  const copyUserId = (id: string) => {
    void navigator.clipboard.writeText(id)
    toast.success("已复制用户 ID")
  }

  const claimColumns: DataTableColumn<DeveloperGiftClaimRow>[] = [
    {
      key: "userId",
      header: "用户",
      cell: (r) => (
        <div className="flex items-center gap-1">
          <code className="text-xs" title={r.userId}>
            {r.userId.slice(0, 12)}…
          </code>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0"
            onClick={(e) => {
              e.stopPropagation()
              copyUserId(r.userId)
            }}
          >
            <Copy className="h-3 w-3" />
          </Button>
        </div>
      ),
    },
    {
      key: "gift",
      header: "礼物",
      cell: (r) => (
        <div>
          <div className="text-sm font-medium">{r.giftTypeDisplayName}</div>
          <Badge variant="outline">{GIFT_TYPE_LABEL[r.giftTypeKind]}</Badge>
        </div>
      ),
    },
    {
      key: "amount",
      header: "金额",
      width: "100px",
      cell: (r) =>
        r.giftTypeKind === "balance"
          ? `¥${r.amountClaimed.toFixed(2)}`
          : r.amountClaimed,
    },
    {
      key: "status",
      header: "状态",
      width: "100px",
      cell: (r) => (
        <Badge variant="outline">{STATUS_LABEL[r.status] ?? r.status}</Badge>
      ),
    },
    {
      key: "claimedAt",
      header: "领取时间",
      width: "160px",
      cell: (r) => (
        <span className="text-xs text-muted-foreground">
          {formatDbTimestamp(r.claimedAt, "zh-CN")}
        </span>
      ),
    },
    {
      key: "processedAt",
      header: "处理时间",
      width: "160px",
      cell: (r) => (
        <span className="text-xs text-muted-foreground">
          {r.processedAt ? formatDbTimestamp(r.processedAt, "zh-CN") : "—"}
        </span>
      ),
    },
  ]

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
            <div className="space-y-2 text-sm">
              <p>
                确定要删除 <strong>{deleteTarget.displayName}</strong> 吗？
                若已有用户领取记录，将自动改为停用。
              </p>
              <p className="text-destructive">此操作不可撤销。</p>
            </div>
          }
          variant="destructive"
          confirmLabel="确认删除"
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
            <DataTable
              columns={claimColumns}
              rows={claims}
              rowKey={(r) => r.id}
              emptyTitle="暂无领取记录"
            />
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
