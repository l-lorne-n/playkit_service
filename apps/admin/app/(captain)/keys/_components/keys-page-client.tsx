"use client"

import * as React from "react"
import {
  AlertTriangle,
  ArrowRight,
  Edit,
  Key as KeyIcon,
  Plus,
  TestTube,
  Trash2,
  XCircle,
} from "lucide-react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  InlineSpinner,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui"
import { toast } from "sonner"
import {
  DataTable,
  type DataTableColumn,
  PageToolbar,
} from "@/components/primitives"
import { useAction } from "@/hooks/use-action"
import { useTableState } from "@/hooks/use-table-state"
import { formatDbTimestamp, formatDbDate } from "@/lib/date-utils"
import type {
  KeyRow,
  ProviderOption,
  TemplateUsingKey,
} from "../_types"
import {
  deleteKeyAction,
  migrateAndDeleteKeyAction,
  testKeyAction,
} from "../_actions"
import { CreateKeyDialog } from "./create-key-dialog"
import { EditKeyDialog } from "./edit-key-dialog"

type Props = {
  rows: KeyRow[]
  total: number
  search: string
  provider: string
  providerOptions: ProviderOption[]
}

function getExpiryBadge(expiresAt: string | null) {
  if (!expiresAt) return null
  const diff = new Date(expiresAt).getTime() - Date.now()
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24))
  if (days <= 0) {
    return (
      <Badge variant="destructive" className="gap-1">
        <XCircle className="h-3 w-3" />
        已过期
      </Badge>
    )
  }
  if (days <= 15) {
    return (
      <Badge variant="secondary" className="gap-1 bg-amber-100 text-amber-800">
        <AlertTriangle className="h-3 w-3" />
        {days} 天后过期
      </Badge>
    )
  }
  return null
}

function getStatusBadge(row: KeyRow) {
  if (!row.isActive)
    return <Badge variant="outline">已禁用</Badge>
  if (row.consecutiveErrors > 3)
    return <Badge variant="destructive">错误过多</Badge>
  if (row.consecutiveErrors > 0)
    return (
      <Badge variant="secondary" className="bg-amber-100 text-amber-800">
        有错误
      </Badge>
    )
  return <Badge className="bg-green-100 text-green-800">正常</Badge>
}

export function KeysPageClient({
  rows,
  total,
  search,
  provider,
  providerOptions,
}: Props) {
  const { update } = useTableState({ search })
  const [searchValue, setSearchValue] = React.useState(search)
  const [createOpen, setCreateOpen] = React.useState(false)
  const [editTarget, setEditTarget] = React.useState<KeyRow | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<KeyRow | null>(null)
  const [migrateState, setMigrateState] = React.useState<{
    source: KeyRow
    templates: TemplateUsingKey[]
  } | null>(null)
  const [targetKeyId, setTargetKeyId] = React.useState<string>("")

  React.useEffect(() => setSearchValue(search), [search])
  React.useEffect(() => {
    if (searchValue === search) return
    const t = setTimeout(() => update({ search: searchValue, page: 1 }), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue])

  const { run: runTest, isPending: testing } = useAction(testKeyAction, {
    errorToast: true,
    onSuccess: (data) => {
      if (data.success) {
        const model = data.testedModel ? `（模型：${data.testedModel}）` : ""
        toast.success(`测试通过${model} · ${data.responseTime}ms`)
      } else {
        const model = data.testedModel ? `（模型：${data.testedModel}）` : ""
        toast.error(`测试失败${model}：${data.error ?? "未知错误"}`)
      }
    },
  })

  const { run: runDelete, isPending: deleting } = useAction(deleteKeyAction, {
    errorToast: true,
    onSuccess: (data) => {
      if (data.deleted) {
        toast.success("密钥已删除")
        setDeleteTarget(null)
      } else {
        const source = deleteTarget
        if (source) {
          setMigrateState({ source, templates: data.templates })
          setTargetKeyId("")
        }
        setDeleteTarget(null)
      }
    },
  })

  const { run: runMigrate, isPending: migrating } = useAction(
    migrateAndDeleteKeyAction,
    {
      errorToast: true,
      successToast: (data) => `已迁移 ${data.migratedCount} 个模板，密钥已删除`,
      onSuccess: () => {
        setMigrateState(null)
        setTargetKeyId("")
      },
    },
  )

  const otherKeysSameProvider = React.useMemo(() => {
    if (!migrateState) return []
    return rows.filter(
      (r) =>
        r.provider === migrateState.source.provider &&
        r.id !== migrateState.source.id &&
        r.isActive,
    )
  }, [rows, migrateState])

  const columns: DataTableColumn<KeyRow>[] = [
    {
      key: "provider",
      header: "Provider",
      width: "140px",
      cell: (r) => <span className="font-medium">{r.provider}</span>,
    },
    {
      key: "keyName",
      header: "密钥名称",
      cell: (r) => (
        <div className="flex flex-col">
          <span className="font-medium">{r.keyName}</span>
          <span className="truncate text-xs text-muted-foreground">
            {r.description || "—"}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: "状态",
      width: "140px",
      cell: (r) => (
        <div className="flex flex-col gap-1">
          {getStatusBadge(r)}
          {getExpiryBadge(r.expiresAt)}
        </div>
      ),
    },
    {
      key: "expiry",
      header: "有效期",
      width: "160px",
      cell: (r) => (
        <span className="text-xs text-muted-foreground">
          {r.expiresAt ? formatDbDate(r.expiresAt, "zh-CN") : "永不过期"}
        </span>
      ),
    },
    {
      key: "usage",
      header: "使用 / 错误",
      width: "120px",
      align: "right",
      cell: (r) => (
        <div className="text-right tabular-nums text-sm">
          <div>{r.usageCount.toLocaleString()}</div>
          <div
            className={
              r.consecutiveErrors > 0
                ? "text-destructive"
                : "text-muted-foreground"
            }
          >
            {r.consecutiveErrors} 错误
          </div>
        </div>
      ),
    },
    {
      key: "lastUsedAt",
      header: "最近使用",
      width: "180px",
      cell: (r) => (
        <span className="text-xs text-muted-foreground">
          {r.lastUsedAt ? formatDbTimestamp(r.lastUsedAt, "zh-CN") : "从未"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      width: "140px",
      align: "right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            title="测试密钥"
            disabled={testing}
            onClick={(e) => {
              e.stopPropagation()
              void runTest({ keyId: r.id })
            }}
          >
            <TestTube className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="编辑"
            onClick={(e) => {
              e.stopPropagation()
              setEditTarget(r)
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
              setDeleteTarget(r)
            }}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <KeyIcon className="h-5 w-5" />
          密钥库管理
        </CardTitle>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          添加密钥
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <PageToolbar
          search={searchValue}
          onSearchChange={setSearchValue}
          searchPlaceholder="按 Provider、名称、描述搜索……"
        >
          <Select
            value={provider || "__all__"}
            onValueChange={(v) =>
              update({
                filters: { provider: v === "__all__" ? null : v },
                page: 1,
              })
            }
          >
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="全部 Provider" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">全部 Provider</SelectItem>
              {providerOptions.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PageToolbar>

        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyTitle="暂无密钥"
          emptyDescription="点击右上角添加新的 Provider 密钥"
        />
        <div className="text-xs text-muted-foreground">
          共 {total} 条记录
        </div>
      </CardContent>

      <CreateKeyDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        providerOptions={providerOptions}
      />

      {editTarget ? (
        <EditKeyDialog
          open
          onOpenChange={(o) => !o && setEditTarget(null)}
          keyRow={editTarget}
        />
      ) : null}

      {/* Delete confirm */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && !deleting && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删除密钥</DialogTitle>
            <DialogDescription>
              确认删除 {deleteTarget?.provider}:{deleteTarget?.keyName} 吗？
              如果有模板正在使用，系统会提示迁移。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              取消
            </Button>
            <Button
              variant="destructive"
              disabled={deleting}
              onClick={() => {
                if (deleteTarget) void runDelete({ keyId: deleteTarget.id })
              }}
            >
              {deleting ? <InlineSpinner size="sm" className="mr-2" /> : null}
              删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Migrate dialog */}
      <Dialog
        open={Boolean(migrateState)}
        onOpenChange={(o) => {
          if (!o && !migrating) {
            setMigrateState(null)
            setTargetKeyId("")
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              密钥正在被使用
            </DialogTitle>
            <DialogDescription>
              以下 {migrateState?.templates.length ?? 0} 个平台模型正在使用该密钥，
              请选择一个同 Provider 的新密钥进行迁移后删除。
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="space-y-4">
              <div className="max-h-48 overflow-y-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted text-xs">
                    <tr>
                      <th className="px-3 py-2 text-left">模型</th>
                      <th className="px-3 py-2 text-left">实际模型</th>
                      <th className="px-3 py-2 text-left">状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {migrateState?.templates.map((t) => (
                      <tr key={t.id} className="border-t">
                        <td className="px-3 py-2 font-medium">{t.modelName}</td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {t.correspondingModelName}
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            variant={t.isActive ? "default" : "secondary"}
                          >
                            {t.isActive ? "活跃" : "停用"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-2">
                <Label>选择迁移目标密钥</Label>
                {otherKeysSameProvider.length > 0 ? (
                  <Select value={targetKeyId} onValueChange={setTargetKeyId}>
                    <SelectTrigger>
                      <SelectValue placeholder="选择目标密钥……" />
                    </SelectTrigger>
                    <SelectContent>
                      {otherKeysSameProvider.map((k) => (
                        <SelectItem key={k.id} value={k.id}>
                          {k.keyName}
                          {k.description ? ` — ${k.description}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
                    <AlertTriangle className="mr-1 inline h-4 w-4" />
                    没有其他可用的 {migrateState?.source.provider} 密钥。请先添加新密钥。
                  </div>
                )}
              </div>

              {targetKeyId ? (
                <div className="flex items-center gap-2 rounded-md bg-muted p-3 text-sm">
                  <span>{migrateState?.source.keyName}</span>
                  <ArrowRight className="h-4 w-4" />
                  <span>
                    {otherKeysSameProvider.find((k) => k.id === targetKeyId)?.keyName}
                  </span>
                  <span className="text-muted-foreground">
                    （{migrateState?.templates.length ?? 0} 个模板）
                  </span>
                </div>
              ) : null}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={migrating}
              onClick={() => {
                setMigrateState(null)
                setTargetKeyId("")
              }}
            >
              取消
            </Button>
            <Button
              variant="destructive"
              disabled={!targetKeyId || migrating}
              onClick={() => {
                if (!migrateState || !targetKeyId) return
                void runMigrate({
                  keyId: migrateState.source.id,
                  targetKeyId,
                })
              }}
            >
              {migrating ? <InlineSpinner size="sm" className="mr-2" /> : null}
              迁移并删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
