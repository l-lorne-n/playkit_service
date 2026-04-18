"use client"

import * as React from "react"
import {
  AlertTriangle,
  Edit,
  Eye,
  EyeOff,
  Layers,
  Plus,
  Trash2,
} from "lucide-react"
import type { Roles } from "@playkit/auth"
import { Badge, Button, Switch } from "@playkit/ui"
import { toast } from "sonner"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
} from "@playkit/console/components"
import { useAction } from "@playkit/console/hooks"
import type { ModelGroupRow } from "../_types"
import { MODEL_TYPE_LABEL } from "../_types"
import {
  deleteModelGroupAction,
  toggleModelGroupActiveAction,
} from "../_actions"
import { ModelGroupFormDialog } from "./model-group-form-dialog"

type Props = {
  groups: ModelGroupRow[]
  viewerRole: Roles
  onNavigateToTemplates?: (groupId: string) => void
}

export function ModelGroupsTab({ groups, viewerRole, onNavigateToTemplates }: Props) {
  const [createOpen, setCreateOpen] = React.useState(false)
  const [editTarget, setEditTarget] = React.useState<ModelGroupRow | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<ModelGroupRow | null>(
    null,
  )

  const canDelete =
    viewerRole === "administrator" ||
    viewerRole === "super_admin" ||
    viewerRole === "creator"

  const [togglingIds, setTogglingIds] = React.useState<Set<string>>(
    () => new Set(),
  )

  const toggleActive = React.useCallback(
    async (input: { groupId: string; isActive: boolean }) => {
      setTogglingIds((prev) => new Set(prev).add(input.groupId))
      try {
        const result = await toggleModelGroupActiveAction(input)
        if (result.ok) {
          toast.success(
            result.data.isActive ? "模型组已启用" : "模型组已停用",
          )
        } else {
          toast.error(result.message ?? "操作失败")
        }
      } catch {
        toast.error("操作失败")
      } finally {
        setTogglingIds((prev) => {
          const next = new Set(prev)
          next.delete(input.groupId)
          return next
        })
      }
    },
    [],
  )

  const columns: DataTableColumn<ModelGroupRow>[] = [
    {
      key: "modelName",
      header: "模型",
      cell: (r) => (
        <div className="flex flex-col">
          <span className="font-medium">{r.modelName}</span>
          {r.description ? (
            <span className="truncate text-xs text-muted-foreground">
              {r.description}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "modelType",
      header: "类型",
      width: "100px",
      cell: (r) => (
        <Badge variant="outline">{MODEL_TYPE_LABEL[r.modelType]}</Badge>
      ),
    },
    {
      key: "providers",
      header: "Providers",
      width: "180px",
      cell: (r) => (
        <div className="flex items-center gap-2 text-sm">
          <Layers className="h-4 w-4 text-muted-foreground" />
          <button
            type="button"
            className="font-medium hover:underline"
            title="查看该组的模板"
            onClick={() => onNavigateToTemplates?.(r.groupId)}
          >
            {r.providerCount}
          </button>
          <span className="text-xs text-muted-foreground">
            (健康 {r.healthyCount} / 异常 {r.unhealthyCount})
          </span>
        </div>
      ),
    },
    {
      key: "failover",
      header: "故障转移",
      width: "140px",
      cell: (r) =>
        r.enableFailover ? (
          <Badge>启用</Badge>
        ) : (
          <Badge variant="outline">未启用</Badge>
        ),
    },
    {
      key: "visibility",
      header: "可见",
      width: "80px",
      cell: (r) =>
        r.isVisible ? (
          <Eye className="h-4 w-4 text-muted-foreground" />
        ) : (
          <EyeOff className="h-4 w-4 text-muted-foreground" />
        ),
    },
    {
      key: "isActive",
      header: "启用",
      width: "80px",
      cell: (r) => (
        <Switch
          checked={r.isActive}
          disabled={togglingIds.has(r.groupId)}
          onCheckedChange={(v) =>
            void toggleActive({ groupId: r.groupId, isActive: v })
          }
        />
      ),
    },
    {
      key: "actions",
      header: "",
      width: "120px",
      align: "right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            title="编辑"
            onClick={() => setEditTarget(r)}
          >
            <Edit className="h-4 w-4" />
          </Button>
          {canDelete ? (
            <Button
              variant="ghost"
              size="sm"
              title="删除"
              onClick={() => setDeleteTarget(r)}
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
          模型组可包含多个 Provider 模板以支持负载均衡和故障转移。
        </p>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          新建模型组
        </Button>
      </div>

      <DataTable
        columns={columns}
        rows={groups}
        rowKey={(r) => r.groupId}
        emptyTitle="暂无模型组"
        emptyDescription="点击右上角新建模型组"
      />

      <ModelGroupFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        mode="create"
      />

      {editTarget ? (
        <ModelGroupFormDialog
          open
          onOpenChange={(o) => !o && setEditTarget(null)}
          mode="edit"
          initial={editTarget}
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          variant="destructive"
          title="删除模型组"
          description={
            <div className="space-y-2 text-sm">
              <p className="flex items-center gap-1 text-destructive">
                <AlertTriangle className="h-4 w-4" />
                此操作为软删除，组内模板的 group_id 会被清空
              </p>
              <p>
                即将删除模型组 <strong>{deleteTarget.modelName}</strong>。
              </p>
            </div>
          }
          confirmLabel="确认删除"
          action={() => deleteModelGroupAction({ groupId: deleteTarget.groupId })}
          successToast="模型组已删除"
        />
      ) : null}
    </div>
  )
}
