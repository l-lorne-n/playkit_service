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
  Input,
} from "@playkit/ui"
import {
  ConfirmDialog,
  DataTable,
  PageToolbar,
  type DataTableColumn,
} from "@playkit/console/components"
import { Plus, Key as KeyIcon, Trash2 } from "lucide-react"
import type { ProviderOption, ProviderRow } from "../_types"
import {
  removeKeyAction,
  removeProviderAction,
} from "../_actions"
import { CreateProviderDialog } from "./create-provider-dialog"
import { AddKeyDialog } from "./add-key-dialog"
import { EditLabelDialog } from "./edit-label-dialog"

type Props = {
  rows: ProviderRow[]
  total: number
  search: string
  providerOptions: ProviderOption[]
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
    remaining: number
  } | null>(null)
  const [editLabelTarget, setEditLabelTarget] = React.useState<ProviderRow | null>(null)

  function pushSearch(next: string) {
    const params = new URLSearchParams(sp?.toString() ?? "")
    if (next) params.set("q", next)
    else params.delete("q")
    router.push(`/keys?${params.toString()}`)
  }

  const columns: DataTableColumn<ProviderRow>[] = [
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
          {row.keyCount}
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
          {row.keyCount > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setRemoveKeyTarget({
                  provider: row.provider,
                  keyIndex: row.keyCount - 1,
                  remaining: row.keyCount - 1,
                })
              }
              title="删除最后一把 key"
            >
              <Trash2 className="mr-1 h-3 w-3" />
              移除尾 key
            </Button>
          )}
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

  return (
    <div className="space-y-4">
      <PageToolbar
        search={q}
        onSearchChange={(v) => {
          setQ(v)
          pushSearch(v)
        }}
        searchPlaceholder="按 provider id 或 label 搜索"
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
            密钥库（Edge Config）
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
          title="移除 key"
          description={`确定从 ${removeKeyTarget.provider} 移除尾部 key（剩余 ${removeKeyTarget.remaining} 把）？`}
          confirmLabel="移除"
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
