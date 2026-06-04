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
import { Copy, Edit, Eye, Plus, Power, Trash2 } from "lucide-react"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  PageToolbar,
} from "@playkit/console/components"
import { toast } from "sonner"
import { formatDbTimestamp } from "@/lib/date-utils"
import { getLocalizedText } from "@/lib/i18n-utils"
import { useAction } from "@playkit/console/hooks"
import {
  deleteRechargePromotionAction,
  toggleRechargePromotionAction,
} from "../_actions"
import type {
  PromotionClaimRow,
  PromotionType,
  RechargePromotionRow,
} from "../_types"
import { PromotionFormDialog } from "./promotion-form-dialog"

type Props = {
  promotions: RechargePromotionRow[]
  claims: PromotionClaimRow[]
}

const TYPE_LABEL: Record<PromotionType, string> = {
  first_recharge: "首充",
  cumulative: "累计",
  time_limited: "限时",
  special: "特别",
}

export function RechargePromotionsTab({ promotions, claims }: Props) {
  const [search, setSearch] = React.useState("")
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [editing, setEditing] =
    React.useState<RechargePromotionRow | null>(null)
  const [deleteTarget, setDeleteTarget] =
    React.useState<RechargePromotionRow | null>(null)
  const [toggleTarget, setToggleTarget] = React.useState<{
    row: RechargePromotionRow
    newActive: boolean
  } | null>(null)
  const [claimsOpen, setClaimsOpen] = React.useState(false)

  const toggleAction = useAction(toggleRechargePromotionAction, {
    successToast: "活动状态已更新",
  })

  const filtered = React.useMemo(() => {
    if (!search.trim()) return promotions
    const q = search.trim().toLowerCase()
    return promotions.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.displayName.toLowerCase().includes(q),
    )
  }, [promotions, search])

  const copyUserId = (id: string) => {
    void navigator.clipboard.writeText(id)
    toast.success("已复制用户 ID")
  }

  const claimColumns: DataTableColumn<PromotionClaimRow>[] = [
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
      key: "promotion",
      header: "活动",
      cell: (r) =>
        getLocalizedText(r.promotionDisplayName, "zh-CN") ||
        r.promotionDisplayName ||
        "—",
    },
    {
      key: "originalAmount",
      header: "原始金额",
      width: "100px",
      cell: (r) => `$${r.originalAmount.toFixed(2)}`,
    },
    {
      key: "discountAmount",
      header: "优惠",
      width: "100px",
      cell: (r) => (
        <span className="text-green-600">-${r.discountAmount.toFixed(2)}</span>
      ),
    },
    {
      key: "finalAmount",
      header: "实付",
      width: "100px",
      cell: (r) => (
        <span className="font-medium">${r.finalAmount.toFixed(2)}</span>
      ),
    },
    {
      key: "claimedAt",
      header: "时间",
      width: "160px",
      cell: (r) => (
        <span className="text-xs text-muted-foreground">
          {formatDbTimestamp(r.claimedAt, "zh-CN")}
        </span>
      ),
    },
  ]

  const columns: DataTableColumn<RechargePromotionRow>[] = [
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
            <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {getLocalizedText(row.description, "zh-CN")}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "type",
      header: "类型",
      width: "90px",
      cell: (row) => <Badge>{TYPE_LABEL[row.promotionType]}</Badge>,
    },
    {
      key: "rule",
      header: "优惠规则",
      width: "200px",
      cell: (row) => (
        <div className="text-xs">
          {row.discountRate != null ? (
            <div>
              折扣率：
              <span className="font-medium">
                {(row.discountRate * 100).toFixed(0)}%
              </span>
            </div>
          ) : null}
          {row.discountAmount != null ? (
            <div>
              固定减免：
              <span className="font-medium">${row.discountAmount.toFixed(2)}</span>
            </div>
          ) : null}
          {row.minAmount != null ? (
            <div className="text-muted-foreground">
              最低 ${row.minAmount.toFixed(2)}
            </div>
          ) : null}
          {row.maxDiscount != null ? (
            <div className="text-muted-foreground">
              封顶 ${row.maxDiscount.toFixed(2)}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "valid",
      header: "有效期",
      width: "200px",
      cell: (row) => (
        <div className="text-xs text-muted-foreground">
          {row.validFrom ? formatDbTimestamp(row.validFrom, "zh-CN") : "—"}
          <br />
          {row.validUntil ? formatDbTimestamp(row.validUntil, "zh-CN") : "—"}
        </div>
      ),
    },
    {
      key: "status",
      header: "状态",
      width: "100px",
      cell: (row) =>
        row.isActive ? (
          <Badge>启用</Badge>
        ) : (
          <Badge variant="secondary">停用</Badge>
        ),
    },
    {
      key: "actions",
      header: "",
      width: "160px",
      align: "right",
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            title={row.isActive ? "停用" : "启用"}
            onClick={(e) => {
              e.stopPropagation()
              setToggleTarget({ row, newActive: !row.isActive })
            }}
          >
            <Power className={`h-4 w-4 ${row.isActive ? "text-green-600" : "text-muted-foreground"}`} />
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

  const stats = React.useMemo(() => {
    const active = promotions.filter((p) => p.isActive).length
    const totalDiscount = claims.reduce(
      (s, c) => s + (c.discountAmount ?? 0),
      0,
    )
    return {
      total: promotions.length,
      active,
      claims: claims.length,
      totalDiscount,
    }
  }, [promotions, claims])

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <PromotionStat label="活动总数" value={stats.total} />
        <PromotionStat label="进行中" value={stats.active} />
        <PromotionStat label="累计领取" value={stats.claims} />
        <PromotionStat
          label="累计优惠"
          value={`$${stats.totalDiscount.toFixed(2)}`}
        />
      </div>
      <Card>
        <CardContent className="space-y-4 p-4">
          <PageToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="按活动名称搜索……"
            right={
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setClaimsOpen(true)}
                >
                  <Eye className="mr-2 h-4 w-4" />
                  使用记录
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setEditing(null)
                    setDialogOpen(true)
                  }}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  创建活动
                </Button>
              </>
            }
          />
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(r) => r.id}
            emptyTitle="暂无充值活动"
          />
        </CardContent>
      </Card>

      {dialogOpen ? (
        <PromotionFormDialog
          open={dialogOpen}
          onOpenChange={(o) => {
            setDialogOpen(o)
            if (!o) setEditing(null)
          }}
          editing={editing}
        />
      ) : null}

      {toggleTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setToggleTarget(null)}
          title={toggleTarget.newActive ? "启用充值活动" : "停用充值活动"}
          description={
            <p>
              确定要{toggleTarget.newActive ? "启用" : "停用"}{" "}
              <strong>{getLocalizedText(toggleTarget.row.displayName, "zh-CN") || toggleTarget.row.name}</strong>{" "}
              吗？
            </p>
          }
          variant={toggleTarget.newActive ? "default" : "destructive"}
          confirmLabel={toggleTarget.newActive ? "确认启用" : "确认停用"}
          successToast="活动状态已更新"
          action={() =>
            toggleRechargePromotionAction({
              id: toggleTarget.row.id,
              isActive: toggleTarget.newActive,
            })
          }
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          title="删除充值活动"
          description={
            <p>
              确定要删除 <strong>{deleteTarget.displayName}</strong> 吗？此操作不可撤销。
              如果该活动已有使用记录，删除后关联数据将丢失。
            </p>
          }
          variant="destructive"
          confirmLabel="确认删除"
          successToast="活动已删除"
          action={() => deleteRechargePromotionAction({ id: deleteTarget.id })}
        />
      ) : null}

      <Dialog open={claimsOpen} onOpenChange={setClaimsOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>充值活动使用记录</DialogTitle>
            <DialogDescription>
              共 {claims.length} 条最近的使用记录。
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <DataTable
              columns={claimColumns}
              rows={claims}
              rowKey={(r) => r.id}
              emptyTitle="暂无使用记录"
            />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function PromotionStat({
  label,
  value,
}: {
  label: string
  value: React.ReactNode
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-xl font-bold">{value}</div>
      </CardContent>
    </Card>
  )
}
