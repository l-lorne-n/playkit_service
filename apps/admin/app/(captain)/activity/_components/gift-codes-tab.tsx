"use client"

import * as React from "react"
import { toast } from "sonner"
import {
  Badge,
  Button,
  Card,
  CardContent,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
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
} from "@playkit/ui"
import {
  CheckCircle,
  Clock,
  Copy,
  Gift,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Trash2,
  Users,
  XCircle,
} from "lucide-react"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  FormDialog,
  PageToolbar,
} from "@playkit/console/components"
import { useAction } from "@playkit/console/hooks"
import { formatDbTimestamp } from "@/lib/date-utils"
import type { z } from "zod"
import {
  CreateGiftCodeSchema,
  UpdateGiftCodeSchema,
  type CreateGiftCodeInput,
  type UpdateGiftCodeInput,
} from "../_schemas"
import {
  createGiftCodeAction,
  deactivateGiftCodeAction,
  reactivateGiftCodeAction,
  updateGiftCodeAction,
  listGiftCodeRedemptionsAction,
} from "../_actions"
import type { GiftCodeRow, GiftCodeRedemptionRow } from "../_types"

type Props = {
  rows: GiftCodeRow[]
}

function isExpired(expiresAt: string | null) {
  if (!expiresAt) return false
  return new Date(expiresAt).getTime() < Date.now()
}

export function GiftCodesTab({ rows }: Props) {
  const [search, setSearch] = React.useState("")
  const [createOpen, setCreateOpen] = React.useState(false)
  const [editTarget, setEditTarget] = React.useState<GiftCodeRow | null>(null)
  const [deactivateTarget, setDeactivateTarget] =
    React.useState<GiftCodeRow | null>(null)
  const [claimsTarget, setClaimsTarget] = React.useState<GiftCodeRow | null>(
    null,
  )
  const [claims, setClaims] = React.useState<GiftCodeRedemptionRow[]>([])
  const [claimsLoading, setClaimsLoading] = React.useState(false)

  const reactivate = useAction(reactivateGiftCodeAction, {
    successToast: "礼品码已重新启用",
  })

  React.useEffect(() => {
    if (!claimsTarget) return
    let cancelled = false
    setClaimsLoading(true)
    setClaims([])
    listGiftCodeRedemptionsAction({ giftCodeId: claimsTarget.id }).then((res) => {
      if (cancelled) return
      if (res.ok) setClaims(res.data)
      else toast.error(res.message)
      setClaimsLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [claimsTarget])

  const filtered = React.useMemo(() => {
    if (!search.trim()) return rows
    const q = search.trim().toLowerCase()
    return rows.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.credits.toString().includes(q),
    )
  }, [rows, search])

  const stats = React.useMemo(() => {
    const totalRedeems = rows.reduce((sum, r) => sum + r.currentUses, 0)
    const validCount = rows.filter(
      (r) =>
        r.isActive &&
        !isExpired(r.expiresAt) &&
        r.currentUses < r.maxUses,
    ).length
    const dispensed = rows.reduce(
      (sum, r) => sum + r.credits * r.currentUses,
      0,
    )
    return { total: rows.length, validCount, totalRedeems, dispensed }
  }, [rows])

  const copy = (code: string) => {
    void navigator.clipboard.writeText(code)
    toast.success("已复制")
  }

  const columns: DataTableColumn<GiftCodeRow>[] = [
    {
      key: "code",
      header: "礼品码",
      cell: (row) => (
        <div className="flex items-center gap-2">
          <code className="rounded border bg-muted px-2 py-1 font-mono text-xs">
            {row.code}
          </code>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0"
            onClick={(e) => {
              e.stopPropagation()
              copy(row.code)
            }}
          >
            <Copy className="h-3 w-3" />
          </Button>
        </div>
      ),
    },
    {
      key: "credits",
      header: "积分",
      width: "100px",
      cell: (row) => <span className="font-medium">{row.credits}</span>,
    },
    {
      key: "uses",
      header: "使用情况",
      width: "200px",
      cell: (row) => {
        const pct = row.maxUses
          ? Math.min(100, (row.currentUses / row.maxUses) * 100)
          : 0
        return (
          <div className="flex items-center gap-2">
            <span className="text-sm">
              {row.currentUses}/{row.maxUses}
            </span>
            <div className="h-2 w-16 overflow-hidden rounded-full bg-muted">
              <div
                className="h-2 rounded-full bg-primary"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )
      },
    },
    {
      key: "status",
      header: "状态",
      width: "110px",
      cell: (row) => {
        if (!row.isActive) {
          return (
            <Badge variant="secondary" className="gap-1">
              <XCircle className="h-3 w-3" />
              已停用
            </Badge>
          )
        }
        if (isExpired(row.expiresAt)) {
          return (
            <Badge variant="destructive" className="gap-1">
              <Clock className="h-3 w-3" />
              已过期
            </Badge>
          )
        }
        if (row.currentUses >= row.maxUses) {
          return (
            <Badge variant="destructive" className="gap-1">
              <Users className="h-3 w-3" />
              已用完
            </Badge>
          )
        }
        return (
          <Badge className="gap-1">
            <CheckCircle className="h-3 w-3" />
            有效
          </Badge>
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
      key: "expiresAt",
      header: "过期时间",
      width: "170px",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.expiresAt
            ? formatDbTimestamp(row.expiresAt, "zh-CN")
            : "永不过期"}
        </span>
      ),
    },
    {
      key: "createdBy",
      header: "创建者",
      width: "130px",
      cell: (row) => (
        <code className="text-xs" title={row.createdBy}>
          {row.createdBy.slice(0, 12)}…
        </code>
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
            className="h-7 w-7 p-0"
            title="领取记录"
            onClick={(e) => {
              e.stopPropagation()
              setClaimsTarget(row)
            }}
          >
            <Receipt className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            title="编辑"
            onClick={(e) => {
              e.stopPropagation()
              setEditTarget(row)
            }}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          {row.isActive ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-destructive hover:text-destructive"
              title="停用"
              onClick={(e) => {
                e.stopPropagation()
                setDeactivateTarget(row)
              }}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-green-600 hover:text-green-600"
              title="重新启用"
              disabled={reactivate.isPending}
              onClick={(e) => {
                e.stopPropagation()
                void reactivate.run({ id: row.id })
              }}
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatBlock
          icon={<Gift className="h-5 w-5 text-primary" />}
          label="礼品码总数"
          value={stats.total}
        />
        <StatBlock
          icon={<CheckCircle className="h-5 w-5 text-green-600" />}
          label="有效礼品码"
          value={stats.validCount}
        />
        <StatBlock
          icon={<Users className="h-5 w-5 text-yellow-600" />}
          label="累计使用"
          value={stats.totalRedeems}
        />
        <StatBlock
          icon={<Clock className="h-5 w-5 text-sky-600" />}
          label="已发放积分"
          value={stats.dispensed.toFixed(1)}
        />
      </div>

      <Card>
        <CardContent className="space-y-4 p-4">
          <PageToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="搜索礼品码……"
            right={
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                创建礼品码
              </Button>
            }
          />
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(r) => r.id}
            emptyTitle="暂无礼品码"
          />
        </CardContent>
      </Card>

      {createOpen ? (
        <FormDialog<
          CreateGiftCodeInput,
          { id: string; code: string; credits: number; maxUses: number; expiresAt: string | null }
        >
          open={createOpen}
          onOpenChange={setCreateOpen}
          title="创建礼品码"
          description="创建后可将礼品码发送给玩家兑换积分。"
          schema={CreateGiftCodeSchema as unknown as z.ZodType<CreateGiftCodeInput, z.ZodTypeDef, CreateGiftCodeInput>}
          defaultValues={{ credits: 1, maxUses: 1, expiresInDays: 0 }}
          action={createGiftCodeAction}
          successToast="已创建礼品码"
          submitLabel="创建"
        >
          {(form) => (
            <>
              <FormField
                control={form.control}
                name="credits"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>积分数量</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="0.1"
                        min="0.1"
                        placeholder="1.0"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="maxUses"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>最大使用次数</FormLabel>
                    <FormControl>
                      <Input type="number" min="1" placeholder="1" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="expiresInDays"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>有效期</FormLabel>
                    <Select
                      value={String(field.value ?? 0)}
                      onValueChange={(v) => field.onChange(Number(v))}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="0">永不过期</SelectItem>
                        <SelectItem value="1">1 天</SelectItem>
                        <SelectItem value="7">7 天</SelectItem>
                        <SelectItem value="30">30 天</SelectItem>
                        <SelectItem value="90">90 天</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>过期后礼品码不可兑换。</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </>
          )}
        </FormDialog>
      ) : null}

      {deactivateTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeactivateTarget(null)}
          title="停用礼品码"
          description={
            <p>
              确定要停用 <code>{deactivateTarget.code}</code> 吗？停用后无法被兑换。
            </p>
          }
          variant="destructive"
          confirmLabel="确认停用"
          successToast="礼品码已停用"
          action={() =>
            deactivateGiftCodeAction({ id: deactivateTarget.id })
          }
        />
      ) : null}

      {editTarget ? (
        <FormDialog<UpdateGiftCodeInput, { id: string }>
          open
          onOpenChange={(o) => !o && setEditTarget(null)}
          title="编辑礼品码"
          description={
            <span>
              修改 <code>{editTarget.code}</code> 的积分、最大使用次数或过期时间。已使用次数（
              {editTarget.currentUses}）不变。
            </span>
          }
          schema={UpdateGiftCodeSchema as unknown as z.ZodType<UpdateGiftCodeInput, z.ZodTypeDef, UpdateGiftCodeInput>}
          defaultValues={{
            id: editTarget.id,
            credits: editTarget.credits,
            maxUses: editTarget.maxUses,
            expiresInDays: -1,
          }}
          action={updateGiftCodeAction}
          successToast="已更新礼品码"
          submitLabel="保存"
        >
          {(form) => (
            <>
              <FormField
                control={form.control}
                name="credits"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>积分数量</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.1" min="0.1" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="maxUses"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>最大使用次数</FormLabel>
                    <FormControl>
                      <Input type="number" min="1" {...field} />
                    </FormControl>
                    <FormDescription>
                      不能小于已使用次数（{editTarget.currentUses}）。
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="expiresInDays"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>过期时间</FormLabel>
                    <Select
                      value={String(field.value ?? -1)}
                      onValueChange={(v) => field.onChange(Number(v))}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="-1">保持不变</SelectItem>
                        <SelectItem value="0">永不过期</SelectItem>
                        <SelectItem value="1">从现在起 1 天</SelectItem>
                        <SelectItem value="7">从现在起 7 天</SelectItem>
                        <SelectItem value="30">从现在起 30 天</SelectItem>
                        <SelectItem value="90">从现在起 90 天</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      当前：{editTarget.expiresAt
                        ? formatDbTimestamp(editTarget.expiresAt, "zh-CN")
                        : "永不过期"}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </>
          )}
        </FormDialog>
      ) : null}

      <Sheet
        open={Boolean(claimsTarget)}
        onOpenChange={(o) => !o && setClaimsTarget(null)}
      >
        <SheetContent className="w-full sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>领取记录</SheetTitle>
            <SheetDescription>
              {claimsTarget ? (
                <>
                  礼品码 <code>{claimsTarget.code}</code> 的兑换记录
                  （{claimsTarget.currentUses}/{claimsTarget.maxUses}）
                </>
              ) : null}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4">
            <DataTable<GiftCodeRedemptionRow>
              columns={[
                {
                  key: "userId",
                  header: "用户",
                  cell: (r) => (
                    <code className="text-xs" title={r.userId}>
                      {r.userId.slice(0, 18)}…
                    </code>
                  ),
                },
                {
                  key: "creditsReceived",
                  header: "获得积分",
                  width: "100px",
                  cell: (r) => <span className="font-medium">{r.creditsReceived}</span>,
                },
                {
                  key: "redeemedAt",
                  header: "兑换时间",
                  width: "180px",
                  cell: (r) => (
                    <span className="text-xs text-muted-foreground">
                      {r.redeemedAt
                        ? formatDbTimestamp(r.redeemedAt, "zh-CN")
                        : "-"}
                    </span>
                  ),
                },
              ]}
              rows={claims}
              rowKey={(r) => r.id}
              isLoading={claimsLoading}
              emptyTitle="暂无领取记录"
            />
          </div>
        </SheetContent>
      </Sheet>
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
