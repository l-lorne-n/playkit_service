"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@playkit/ui"
import {
  ConfirmDialog,
  DataTable,
  PageToolbar,
  type DataTableColumn,
} from "@playkit/console/components"
import {
  ChevronDown,
  ChevronRight,
  Key as KeyIcon,
  Pencil,
  Plug,
  Plus,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import type { ProviderKeyRow, ProviderOption, ProviderRow } from "../_types"
import { removeKeyAction, removeProviderAction, testKeyAction } from "../_actions"
import { CreateProviderDialog } from "./create-provider-dialog"
import { AddKeyDialog } from "./add-key-dialog"
import { EditLabelDialog } from "./edit-label-dialog"
import { RenameKeyDialog } from "./rename-key-dialog"

type Props = {
  rows: ProviderRow[]
  total: number
  search: string
  providerOptions: ProviderOption[]
}

/** Per-key "测试" button: runs one live model call with the key and toasts the verdict. */
function TestKeyButton({ provider, keyIndex }: { provider: string; keyIndex: number }) {
  const [pending, startTransition] = React.useTransition()
  const onTest = () => {
    startTransition(async () => {
      const r = await testKeyAction({ provider, keyIndex })
      if (!r.ok) {
        toast.error(r.message || "无法测试该 key")
        return
      }
      const { verdict, httpStatus, model } = r.data
      if (verdict === "valid") {
        toast.success(`Key 有效 · ${model} 返回 ${httpStatus}`)
      } else if (verdict === "invalid") {
        toast.error(`Key 无效 · 认证失败（HTTP ${httpStatus}）`)
      } else if (verdict === "no_balance") {
        toast.warning(`Key 有效但余额不足（HTTP ${httpStatus}）`)
      } else {
        toast.warning(`Key 已通过认证，但测试调用返回 HTTP ${httpStatus}（${model}）`)
      }
    })
  }
  return (
    <Button size="sm" variant="ghost" onClick={onTest} disabled={pending}>
      <Plug className="mr-1 h-3 w-3" />
      {pending ? "测试中…" : "测试"}
    </Button>
  )
}

export function KeysPageClient({ rows, total, search, providerOptions }: Props) {
  const router = useRouter()
  const sp = useSearchParams()
  const [q, setQ] = React.useState(search)

  const [createOpen, setCreateOpen] = React.useState(false)
  const [addKeyProvider, setAddKeyProvider] = React.useState<string | null>(null)
  const [removeProviderTarget, setRemoveProviderTarget] = React.useState<string | null>(null)
  const [removeKeyTarget, setRemoveKeyTarget] = React.useState<{
    provider: string
    keyIndex: number
    keyName: string
    remaining: number
  } | null>(null)
  const [editLabelTarget, setEditLabelTarget] = React.useState<ProviderRow | null>(null)
  const [renameKeyTarget, setRenameKeyTarget] = React.useState<{
    provider: string
    keyIndex: number
    initialName: string
  } | null>(null)
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set())

  function toggleExpanded(provider: string) {
    setExpanded((cur) => {
      const next = new Set(cur)
      if (next.has(provider)) next.delete(provider)
      else next.add(provider)
      return next
    })
  }

  function pushSearch(next: string) {
    const params = new URLSearchParams(sp?.toString() ?? "")
    if (next) params.set("q", next)
    else params.delete("q")
    router.push(`/keys?${params.toString()}`)
  }

  const columns: DataTableColumn<ProviderRow>[] = [
    {
      key: "expand",
      header: "",
      width: "32px",
      cell: (row) => (
        <button
          type="button"
          onClick={() => toggleExpanded(row.provider)}
          className="text-muted-foreground hover:text-foreground"
          aria-label={expanded.has(row.provider) ? "Collapse" : "Expand"}
        >
          {expanded.has(row.provider) ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </button>
      ),
    },
    {
      key: "provider",
      header: "Provider",
      cell: (row) => <span className="font-mono text-sm">{row.provider}</span>,
    },
    {
      key: "label",
      header: "Label",
      cell: (row) => (
        <button
          type="button"
          className="text-left text-sm hover:underline"
          onClick={() => setEditLabelTarget(row)}
        >
          {row.label ?? <span className="text-muted-foreground">— 设置</span>}
        </button>
      ),
    },
    {
      key: "keyCount",
      header: "Keys",
      align: "right",
      cell: (row) => (
        <Badge variant="secondary" className="gap-1">
          <KeyIcon className="h-3 w-3" />
          {row.keys.length}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setAddKeyProvider(row.provider)}
          >
            <Plus className="mr-1 h-3 w-3" />
            添加 key
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setRemoveProviderTarget(row.provider)}
          >
            <Trash2 className="mr-1 h-3 w-3 text-destructive" />
            删除 provider
          </Button>
        </div>
      ),
    },
  ]

  function expandRow(row: ProviderRow): React.ReactNode {
    if (!expanded.has(row.provider)) return null
    if (row.keys.length === 0) {
      return (
        <div className="px-4 py-3 text-xs text-muted-foreground">
          还没有 key。点击 [添加 key] 增加一把。
        </div>
      )
    }
    return (
      <div className="bg-muted/30 px-4 py-2">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="py-1 text-left font-normal">#</th>
              <th className="py-1 text-left font-normal">名称</th>
              <th className="py-1 text-right font-normal">操作</th>
            </tr>
          </thead>
          <tbody>
            {row.keys.map((k: ProviderKeyRow) => (
              <tr key={k.index} className="border-t border-border/50">
                <td className="py-1.5 font-mono text-xs">{k.index + 1}</td>
                <td className="py-1.5">
                  {k.name ? (
                    <span>{k.name}</span>
                  ) : (
                    <span className="text-muted-foreground">— 未命名</span>
                  )}
                </td>
                <td className="py-1.5 text-right">
                  <div className="flex justify-end gap-1">
                    <TestKeyButton provider={row.provider} keyIndex={k.index} />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setRenameKeyTarget({
                          provider: row.provider,
                          keyIndex: k.index,
                          initialName: k.name,
                        })
                      }
                    >
                      <Pencil className="mr-1 h-3 w-3" />
                      重命名
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setRemoveKeyTarget({
                          provider: row.provider,
                          keyIndex: k.index,
                          keyName: k.name,
                          remaining: row.keys.length - 1,
                        })
                      }
                    >
                      <Trash2 className="mr-1 h-3 w-3 text-destructive" />
                      删除
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <PageToolbar
        search={q}
        onSearchChange={(v) => {
          setQ(v)
          pushSearch(v)
        }}
        searchPlaceholder="按 provider id、label 或 key 名称搜索"
        right={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            添加 Provider
          </Button>
        }
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            密钥库（Edge Config + DB metadata）
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              共 {total} 个 provider · 修改 ≤10 秒全球生效
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable<ProviderRow>
            columns={columns}
            rows={rows}
            rowKey={(r) => r.provider}
            renderRowExtra={expandRow}
            emptyTitle="还没有 provider"
            emptyDescription="点击右上角添加第一个 provider。"
          />
        </CardContent>
      </Card>

      {createOpen && (
        <CreateProviderDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          providerOptions={providerOptions}
        />
      )}

      {addKeyProvider && (
        <AddKeyDialog
          open
          onOpenChange={(v) => !v && setAddKeyProvider(null)}
          provider={addKeyProvider}
        />
      )}

      {editLabelTarget && (
        <EditLabelDialog
          open
          onOpenChange={(v) => !v && setEditLabelTarget(null)}
          provider={editLabelTarget.provider}
          initialLabel={editLabelTarget.label ?? ""}
        />
      )}

      {renameKeyTarget && (
        <RenameKeyDialog
          open
          onOpenChange={(v) => !v && setRenameKeyTarget(null)}
          provider={renameKeyTarget.provider}
          keyIndex={renameKeyTarget.keyIndex}
          initialName={renameKeyTarget.initialName}
        />
      )}

      {removeProviderTarget && (
        <ConfirmDialog
          open
          onOpenChange={(v) => !v && setRemoveProviderTarget(null)}
          title="删除 provider"
          description={`确定删除 provider "${removeProviderTarget}"？该 provider 下所有 key 一并丢失，相关模型调用会立刻失败。`}
          confirmLabel="删除"
          variant="destructive"
          successToast="Provider 已删除"
          action={() =>
            removeProviderAction({ provider: removeProviderTarget })
          }
          onSuccess={() => {
            setRemoveProviderTarget(null)
            router.refresh()
          }}
        />
      )}

      {removeKeyTarget && (
        <ConfirmDialog
          open
          onOpenChange={(v) => !v && setRemoveKeyTarget(null)}
          title="删除 key"
          description={
            `确定删除 ${removeKeyTarget.provider} 的 key #${removeKeyTarget.keyIndex + 1}` +
            (removeKeyTarget.keyName ? `（${removeKeyTarget.keyName}）` : "") +
            `？剩余 ${removeKeyTarget.remaining} 把。`
          }
          confirmLabel="删除"
          variant="destructive"
          successToast="Key 已删除"
          action={() =>
            removeKeyAction({
              provider: removeKeyTarget.provider,
              keyIndex: removeKeyTarget.keyIndex,
            })
          }
          onSuccess={() => {
            setRemoveKeyTarget(null)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}
