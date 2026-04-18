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
} from "@playkit/ui"
import {
  CheckCircle,
  Clock,
  Copy,
  Gift,
  Plus,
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
import { formatDbTimestamp } from "@/lib/date-utils"
import type { z } from "zod"
import {
  CreateGiftCodeSchema,
  type CreateGiftCodeInput,
} from "../_schemas"
import {
  createGiftCodeAction,
  deactivateGiftCodeAction,
} from "../_actions"
import type { GiftCodeRow } from "../_types"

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
  const [deactivateTarget, setDeactivateTarget] =
    React.useState<GiftCodeRow | null>(null)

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
      width: "80px",
      align: "right",
      cell: (row) =>
        row.isActive ? (
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            title="停用"
            onClick={(e) => {
              e.stopPropagation()
              setDeactivateTarget(row)
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        ) : null,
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
