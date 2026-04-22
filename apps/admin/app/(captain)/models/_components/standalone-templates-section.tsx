"use client"

import * as React from "react"
import type { Roles } from "@playkit/auth"
import {
  Badge,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui"
import { ChevronDown, Layers, Pencil, Trash2 } from "lucide-react"
import { toast } from "sonner"
import {
  MODEL_TYPE_LABEL,
  type KeyMeta,
  type ModelGroupRow,
  type ProviderMeta,
  type TemplateRow,
} from "../_types"
import {
  deleteTemplateAction,
  promoteToGroupAction,
  toggleTemplateAction,
} from "../_actions"

type Props = {
  templates: TemplateRow[]
  groups: ModelGroupRow[]
  providers: ProviderMeta[]
  keys: KeyMeta[]
  viewerRole: Roles
  onEditTemplate: (template: TemplateRow) => void
  onCreateTemplate?: () => void
}

export function StandaloneTemplatesSection({
  templates,
  groups,
  providers,
  keys,
  viewerRole,
  onEditTemplate,
  onCreateTemplate,
}: Props) {
  const [open, setOpen] = React.useState(templates.length > 0)
  const [promoteTarget, setPromoteTarget] = React.useState<TemplateRow | null>(null)

  return (
    <>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" className="w-full justify-between">
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <Layers className="h-4 w-4" />
              独立模板（未归组）
              <Badge variant="secondary" className="ml-1">
                {templates.length}
              </Badge>
            </span>
            <ChevronDown
              className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
            />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          {templates.length === 0 ? (
            <div className="mt-2 flex items-center justify-between rounded-md border border-dashed px-4 py-3 text-sm text-muted-foreground">
              <span>暂无独立模板</span>
              {onCreateTemplate && (
                <Button size="sm" variant="outline" onClick={onCreateTemplate}>
                  创建模板
                </Button>
              )}
            </div>
          ) : (
            <div className="mt-2 rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>名称</TableHead>
                    <TableHead className="w-28">Provider</TableHead>
                    <TableHead className="w-24">类型</TableHead>
                    <TableHead className="w-20">状态</TableHead>
                    <TableHead className="w-40" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templates.map((t) => (
                    <TemplateRowItem
                      key={t.id}
                      template={t}
                      onPromote={() => setPromoteTarget(t)}
                      onEdit={() => onEditTemplate(t)}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CollapsibleContent>
      </Collapsible>

      {promoteTarget && (
        <PromoteDialog
          open={!!promoteTarget}
          onOpenChange={(o) => !o && setPromoteTarget(null)}
          template={promoteTarget}
        />
      )}
    </>
  )
}

function TemplateRowItem({
  template: t,
  onPromote,
  onEdit,
}: {
  template: TemplateRow
  onPromote: () => void
  onEdit: () => void
}) {
  const handleToggle = async () => {
    const r = await toggleTemplateAction({
      templateId: t.id,
      isActive: !t.isActive,
    })
    if (!r.ok) toast.error("操作失败")
  }

  const handleDelete = async () => {
    if (!confirm(`确定删除模板「${t.modelName}」？`)) return
    const r = await deleteTemplateAction({ templateId: t.id })
    if (r.ok) toast.success("已删除")
    else toast.error("删除失败")
  }

  return (
    <TableRow>
      <TableCell>
        <div>
          <span className="font-medium">{t.modelName}</span>
          <span className="ml-1 text-xs text-muted-foreground">
            → {t.correspondingModelName}
          </span>
        </div>
      </TableCell>
      <TableCell>
        <Badge variant="outline">{t.provider}</Badge>
      </TableCell>
      <TableCell>
        <Badge variant="secondary">
          {MODEL_TYPE_LABEL[t.modelType as keyof typeof MODEL_TYPE_LABEL] ??
            t.modelType}
        </Badge>
      </TableCell>
      <TableCell>
        <Switch
          checked={t.isActive}
          onCheckedChange={handleToggle}
          aria-label="启用/停用"
        />
      </TableCell>
      <TableCell>
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="sm" onClick={onPromote}>
            <Layers className="mr-1 h-3.5 w-3.5" />
            提升为组
          </Button>
          <Button variant="ghost" size="sm" onClick={onEdit}>
            <Pencil className="mr-1 h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive"
            onClick={handleDelete}
          >
            <Trash2 className="mr-1 h-3.5 w-3.5" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  )
}

function PromoteDialog({
  open,
  onOpenChange,
  template,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  template: TemplateRow
}) {
  const [modelName, setModelName] = React.useState(template.modelName)
  const [modelType, setModelType] = React.useState(
    template.modelType ?? "text",
  )
  const [pending, setPending] = React.useState(false)

  const handleSubmit = async () => {
    if (!modelName.trim()) return
    setPending(true)
    const r = await promoteToGroupAction({
      templateId: template.id,
      modelName: modelName.trim(),
      modelType: modelType as "text" | "image" | "transcription" | "3d",
      description: "",
    })
    setPending(false)
    if (r.ok) {
      toast.success("已提升为模型组")
      onOpenChange(false)
    } else {
      toast.error(r.message ?? "操作失败")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>提升为模型组</DialogTitle>
          <DialogDescription>
            将独立模板「{template.modelName}」提升为一个新的模型组
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>模型组名称</Label>
            <Input
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>模型类型</Label>
            <Select value={modelType} onValueChange={setModelType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(MODEL_TYPE_LABEL).map(([v, label]) => (
                  <SelectItem key={v} value={v}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            取消
          </Button>
          <Button onClick={handleSubmit} disabled={pending || !modelName.trim()}>
            {pending ? "处理中…" : "确认"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
