"use client"

import * as React from "react"
import { Edit, Plus, Trash2 } from "lucide-react"
import type { Roles } from "@playkit/auth"
import {
  Badge,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from "@playkit/ui"
import { toast } from "sonner"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  PageToolbar,
} from "@playkit/console/components"
import type { KeyMeta, ModelGroupRow, ProviderMeta, TemplateRow } from "../_types"
import {
  deleteTemplateAction,
  toggleTemplateAction,
} from "../_actions"
import { TemplateWeightDialog } from "./template-weight-dialog"
import { TemplateFormDialog } from "./template-form-dialog"

type Props = {
  templates: TemplateRow[]
  groups: ModelGroupRow[]
  providers: ProviderMeta[]
  keys: KeyMeta[]
  viewerRole: Roles
  initialGroupFilter?: string
}

export function TemplatesTab({
  templates,
  groups,
  providers,
  keys,
  viewerRole,
  initialGroupFilter,
}: Props) {
  const [search, setSearch] = React.useState("")
  const [providerFilter, setProviderFilter] = React.useState<string>("")
  const [groupFilter, setGroupFilter] = React.useState<string>(initialGroupFilter ?? "")

  React.useEffect(() => {
    if (initialGroupFilter !== undefined) {
      setGroupFilter(initialGroupFilter)
    }
  }, [initialGroupFilter])

  const [createOpen, setCreateOpen] = React.useState(false)
  const [editTarget, setEditTarget] = React.useState<TemplateRow | null>(null)
  const [weightTarget, setWeightTarget] = React.useState<TemplateRow | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<TemplateRow | null>(null)

  const canDelete =
    viewerRole === "maintainer" ||
    viewerRole === "administrator" ||
    viewerRole === "super_admin" ||
    viewerRole === "creator"

  const groupMap = React.useMemo(() => {
    const m = new Map<string, ModelGroupRow>()
    for (const g of groups) m.set(g.groupId, g)
    return m
  }, [groups])

  const providerKeys = React.useMemo(() => {
    const s = new Set<string>()
    for (const t of templates) if (t.provider) s.add(t.provider)
    return Array.from(s).sort()
  }, [templates])

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return templates.filter((t) => {
      if (providerFilter && t.provider !== providerFilter) return false
      if (groupFilter && t.groupId !== groupFilter) return false
      if (!q) return true
      return (
        t.modelName.toLowerCase().includes(q) ||
        t.correspondingModelName.toLowerCase().includes(q) ||
        t.provider.toLowerCase().includes(q)
      )
    })
  }, [templates, search, providerFilter, groupFilter])

  const [togglingIds, setTogglingIds] = React.useState<Set<string>>(
    () => new Set(),
  )

  const toggleActive = React.useCallback(
    async (input: { templateId: string; isActive: boolean }) => {
      setTogglingIds((prev) => new Set(prev).add(input.templateId))
      try {
        const result = await toggleTemplateAction(input)
        if (result.ok) {
          toast.success(result.data.isActive ? "模板已启用" : "模板已停用")
        } else {
          toast.error(result.message ?? "操作失败")
        }
      } catch {
        toast.error("操作失败")
      } finally {
        setTogglingIds((prev) => {
          const next = new Set(prev)
          next.delete(input.templateId)
          return next
        })
      }
    },
    [],
  )

  const columns: DataTableColumn<TemplateRow>[] = [
    {
      key: "name",
      header: "模型名称",
      cell: (t) => (
        <div className="flex flex-col">
          <span className="font-medium">{t.modelName}</span>
          <span className="text-xs text-muted-foreground">
            → {t.correspondingModelName}
          </span>
        </div>
      ),
    },
    {
      key: "provider",
      header: "Provider",
      width: "140px",
      cell: (t) => <Badge variant="outline">{t.provider}</Badge>,
    },
    {
      key: "modelType",
      header: "类型",
      width: "100px",
      cell: (t) => (
        <Badge variant="secondary">{t.modelType ?? "—"}</Badge>
      ),
    },
    {
      key: "group",
      header: "所属模型组",
      width: "180px",
      cell: (t) => {
        if (!t.groupId)
          return <span className="text-xs text-muted-foreground">独立</span>
        const g = groupMap.get(t.groupId)
        return (
          <span className="text-sm">
            {g?.modelName ?? t.groupId.slice(0, 8)}
          </span>
        )
      },
    },
    {
      key: "billing",
      header: "计费",
      width: "120px",
      cell: (t) => (
        <div className="flex flex-col text-xs">
          <Badge variant={t.billingEnabled ? "default" : "secondary"}>
            {t.billingEnabled ? "已开启" : "已关闭"}
          </Badge>
          <span className="mt-1 text-muted-foreground">
            {t.billingMode ?? "—"}
          </span>
        </div>
      ),
    },
    {
      key: "cost",
      header: "价格（USD）",
      width: "160px",
      cell: (t) => (
        <div className="text-xs text-muted-foreground">
          <div>调用 ${t.usdCostPerCall.toFixed(4)}</div>
          <div>
            输入 ${t.inputCostUsdPerMtok.toFixed(4)} / 输出{" "}
            ${t.outputCostUsdPerMtok.toFixed(4)} per Mtok
          </div>
        </div>
      ),
    },
    {
      key: "weight",
      header: "权重",
      width: "80px",
      align: "right",
      cell: (t) => (
        <button
          type="button"
          className="font-mono text-sm hover:underline"
          onClick={() => setWeightTarget(t)}
          title="点击修改权重"
        >
          {t.weight}
        </button>
      ),
    },
    {
      key: "isActive",
      header: "启用",
      width: "80px",
      cell: (t) => (
        <Switch
          checked={t.isActive}
          disabled={togglingIds.has(t.id)}
          onCheckedChange={(v) =>
            void toggleActive({ templateId: t.id, isActive: v })
          }
        />
      ),
    },
    {
      key: "actions",
      header: "",
      width: "120px",
      align: "right",
      cell: (t) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            title="编辑"
            onClick={() => setEditTarget(t)}
          >
            <Edit className="h-4 w-4" />
          </Button>
          {canDelete ? (
            <Button
              variant="ghost"
              size="sm"
              title="删除"
              onClick={() => setDeleteTarget(t)}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          平台模板是 Provider 实际提供的模型。可将多个模板加入模型组以启用故障转移。
        </p>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          创建模板
        </Button>
      </div>
      <PageToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="按名称 / provider 搜索……"
      >
        <Select value={providerFilter} onValueChange={(v) => setProviderFilter(v === "all" ? "" : v)}>
          <SelectTrigger className="w-[160px] h-9 text-sm">
            <SelectValue placeholder="全部 Provider" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部 Provider</SelectItem>
            {providerKeys.map((p) => (
              <SelectItem key={p} value={p}>
                {p}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={groupFilter || "all"} onValueChange={(v) => setGroupFilter(v === "all" ? "" : v)}>
          <SelectTrigger className="w-[180px] h-9 text-sm">
            <SelectValue placeholder="全部模型组" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部模型组</SelectItem>
            {groups.map((g) => (
              <SelectItem key={g.groupId} value={g.groupId}>
                {g.modelName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </PageToolbar>

      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(t) => t.id}
        emptyTitle="暂无平台模板"
        emptyDescription="点击右上角「创建模板」添加第一个平台模型。"
      />

      <TemplateFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        mode="create"
        providers={providers}
        groups={groups}
        keys={keys}
      />

      {editTarget ? (
        <TemplateFormDialog
          open
          onOpenChange={(o) => !o && setEditTarget(null)}
          mode="edit"
          providers={providers}
          groups={groups}
          initial={editTarget}
          keys={keys}
        />
      ) : null}

      {weightTarget ? (
        <TemplateWeightDialog
          open
          onOpenChange={(o) => !o && setWeightTarget(null)}
          template={weightTarget}
          siblings={
            weightTarget.groupId
              ? templates
                  .filter(
                    (t) =>
                      t.groupId === weightTarget.groupId &&
                      t.id !== weightTarget.id,
                  )
                  .map((t) => ({
                    id: t.id,
                    modelName: t.modelName,
                    weight: t.weight,
                  }))
              : undefined
          }
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          variant="destructive"
          title="删除平台模板"
          description={
            <div className="space-y-2 text-sm">
              <p>
                即将删除模板 <strong>{deleteTarget.modelName}</strong>
                （{deleteTarget.provider}）。
              </p>
              <p className="text-destructive">
                此操作为软删除，但使用该模板的游戏会立即失去该 Provider 通道。
              </p>
            </div>
          }
          confirmLabel="确认删除"
          action={() => deleteTemplateAction({ templateId: deleteTarget.id })}
          successToast="模板已删除"
        />
      ) : null}
    </div>
  )
}
