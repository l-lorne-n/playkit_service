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
import { Edit, Eye, Percent, Plus, Trash2 } from "lucide-react"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  PageToolbar,
} from "@/components/primitives"
import { formatDbTimestamp } from "@/lib/date-utils"
import { getLocalizedText } from "@/lib/i18n-utils"
import { useAction } from "@/hooks/use-action"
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
              <span className="font-medium">¥{row.discountAmount.toFixed(2)}</span>
            </div>
          ) : null}
          {row.minAmount != null ? (
            <div className="text-muted-foreground">
              最低 ¥{row.minAmount.toFixed(2)}
            </div>
          ) : null}
          {row.maxDiscount != null ? (
            <div className="text-muted-foreground">
              封顶 ¥{row.maxDiscount.toFixed(2)}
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
              void toggleAction.run({
                id: row.id,
                isActive: !row.isActive,
              })
            }}
          >
            <Percent className="h-4 w-4" />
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

  return (
    <div className="space-y-4">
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

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          title="删除充值活动"
          description={
            <p>
              确定要删除 <strong>{deleteTarget.displayName}</strong> 吗？此操作不可撤销。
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
            <div className="rounded-md border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/30 text-left">
                    <th className="px-3 py-2">用户</th>
                    <th className="px-3 py-2">活动</th>
                    <th className="px-3 py-2">原始金额</th>
                    <th className="px-3 py-2">优惠</th>
                    <th className="px-3 py-2">实付</th>
                    <th className="px-3 py-2">时间</th>
                  </tr>
                </thead>
                <tbody>
                  {claims.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-3 py-8 text-center text-muted-foreground"
                      >
                        暂无使用记录
                      </td>
                    </tr>
                  ) : (
                    claims.map((c) => (
                      <tr key={c.id} className="border-b last:border-0">
                        <td className="px-3 py-2">
                          <code className="text-xs">
                            {c.userId.slice(0, 12)}…
                          </code>
                        </td>
                        <td className="px-3 py-2">
                          {getLocalizedText(c.promotionDisplayName, "zh-CN") ||
                            c.promotionDisplayName ||
                            "—"}
                        </td>
                        <td className="px-3 py-2">
                          ¥{c.originalAmount.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-green-600">
                          -¥{c.discountAmount.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 font-medium">
                          ¥{c.finalAmount.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-xs text-muted-foreground">
                          {formatDbTimestamp(c.claimedAt, "zh-CN")}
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
