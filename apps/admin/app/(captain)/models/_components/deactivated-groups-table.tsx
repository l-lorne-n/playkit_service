"use client"

import type { Roles } from "@playkit/auth"
import {
  Badge,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui"
import { RotateCcw, Trash2 } from "lucide-react"
import { ModelIcon } from "@/components/shared/model-icon"
import { toast } from "sonner"
import {
  MODEL_TYPE_LABEL,
  type ModelGroupRow,
  type ModelType,
} from "../_types"
import { deleteModelGroupAction, restoreGroupAction } from "../_actions"

type Props = {
  groups: ModelGroupRow[]
  viewerRole: Roles
}

const ADMINS: Roles[] = ["administrator", "super_admin", "creator"]

export function DeactivatedGroupsTable({ groups, viewerRole }: Props) {
  const canDelete = ADMINS.includes(viewerRole)

  const handleRestore = async (g: ModelGroupRow) => {
    const r = await restoreGroupAction({ groupId: g.groupId })
    if (r.ok) toast.success(`${g.modelName} 已恢复`)
    else toast.error(r.message ?? "恢复失败")
  }

  const handleDelete = async (g: ModelGroupRow) => {
    if (!confirm(`确定永久删除「${g.modelName}」？此操作不可撤销。`)) return
    const r = await deleteModelGroupAction({ groupId: g.groupId })
    if (r.ok) toast.success("已永久删除")
    else toast.error(r.message ?? "删除失败")
  }

  if (groups.length === 0) {
    return (
      <div className="flex h-24 items-center justify-center text-sm text-muted-foreground">
        无已停用的模型组
      </div>
    )
  }

  return (
    <div className="rounded-md border overflow-hidden">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[36%]">模型</TableHead>
            <TableHead className="w-24">类型</TableHead>
            <TableHead className="w-32">停用时间</TableHead>
            <TableHead className="w-24">Providers</TableHead>
            <TableHead className="w-32" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((g) => (
            <TableRow key={g.groupId} className="opacity-70">
              <TableCell>
                <div className="flex items-center gap-2">
                  <ModelIcon
                    icon={g.icon}
                    modelName={g.modelName}
                    className="h-6 w-6"
                  />
                  <span className="truncate font-medium">{g.modelName}</span>
                </div>
              </TableCell>
              <TableCell>
                <Badge variant="outline">
                  {MODEL_TYPE_LABEL[g.modelType as ModelType] ?? g.modelType}
                </Badge>
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {g.deletedAt
                  ? new Date(g.deletedAt).toLocaleDateString("zh-CN")
                  : "—"}
              </TableCell>
              <TableCell className="text-sm">{g.providerCount} 个</TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRestore(g)}
                  >
                    <RotateCcw className="mr-1 h-3.5 w-3.5" />
                    恢复
                  </Button>
                  {canDelete && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      onClick={() => handleDelete(g)}
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      删除
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
