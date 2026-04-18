"use client"

import * as React from "react"
import {
  ArrowRight,
  Code,
  Edit,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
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
import { ConfirmDialog } from "@playkit/console/components"
import { useAction } from "@playkit/console/hooks"
import { ModelIcon } from "@/components/shared/model-icon"
import {
  getModelTypeLabel,
  type DefaultModelRow,
  type TemplateOption,
} from "../_types"
import {
  deleteDefaultModelAction,
  updateDefaultModelAction,
} from "../_actions"
import { CreateDefaultModelDialog } from "./create-default-model-dialog"

type Props = {
  rows: DefaultModelRow[]
  templates: TemplateOption[]
}

export function DefaultModelsPageClient({ rows, templates }: Props) {
  const [createOpen, setCreateOpen] = React.useState(false)
  const [switchTarget, setSwitchTarget] =
    React.useState<DefaultModelRow | null>(null)
  const [newTemplate, setNewTemplate] = React.useState<string>("")
  const [deleteTarget, setDeleteTarget] =
    React.useState<DefaultModelRow | null>(null)

  const { run: runUpdate, isPending: updating } = useAction(
    updateDefaultModelAction,
    {
      errorToast: true,
      successToast: "切换成功",
      onSuccess: () => {
        setSwitchTarget(null)
        setNewTemplate("")
      },
    },
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Sparkles className="h-6 w-6 text-yellow-500" />
            默认模型管理
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            配置 SDK 中使用的虚拟模型名称。若指向模型属于模型组，将自动启用多 Provider 负载均衡与故障转移。
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          创建默认模型
        </Button>
      </div>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Sparkles className="mx-auto h-12 w-12 text-muted-foreground/50" />
            <p className="mt-2 text-muted-foreground">暂无默认模型</p>
            <p className="text-sm text-muted-foreground">
              点击上方按钮创建第一个默认模型
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {rows.map((row) => (
            <Card key={row.rerouteId}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Badge
                    variant="secondary"
                    className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400"
                  >
                    <Sparkles className="mr-1 h-3 w-3" />
                    默认模型
                  </Badge>
                  <ModelIcon
                    provider={row.provider}
                    iconUrl={row.icon ?? undefined}
                    className="h-8 w-8"
                  />
                </div>
                <CardTitle className="mt-2 flex items-center gap-2 font-mono text-lg">
                  <Code className="h-4 w-4" />
                  {row.virtualName}
                </CardTitle>
                <CardDescription>
                  {getModelTypeLabel(row.modelType)}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    当前指向
                    {row.groupId ? (
                      <Badge className="bg-green-600 text-xs">
                        <Layers className="mr-1 h-3 w-3" />
                        模型组
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs">
                        单一 Provider
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2 rounded bg-muted p-2">
                    <ArrowRight className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">
                        {row.templateName}
                      </div>
                      <div className="flex items-center gap-1 truncate text-sm text-muted-foreground">
                        <span className="opacity-70">{row.provider}</span>
                        <span>→</span>
                        <span>{row.correspondingModelName}</span>
                      </div>
                    </div>
                  </div>
                  {row.groupId ? (
                    <div className="flex items-center gap-1 text-xs text-green-600">
                      <Zap className="h-3 w-3" />
                      支持多 Provider 负载均衡和自动故障转移
                    </div>
                  ) : null}
                </div>

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setSwitchTarget(row)
                      setNewTemplate("")
                    }}
                  >
                    <Edit className="mr-1 h-3 w-3" />
                    切换模板
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setDeleteTarget(row)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {rows.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold">{rows.length}</div>
              <p className="text-sm text-muted-foreground">默认模型总数</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-green-600">
                {rows.filter((r) => r.groupId).length}
              </div>
              <p className="flex items-center gap-1 text-sm text-muted-foreground">
                <Layers className="h-3 w-3" />
                支持故障转移
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold">
                {rows.filter((r) => r.modelType === "text").length}
              </div>
              <p className="text-sm text-muted-foreground">文本模型</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold">
                {rows.filter((r) => r.modelType === "image").length}
              </div>
              <p className="text-sm text-muted-foreground">图像模型</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold">
                {rows.filter((r) => r.modelType === "3d").length}
              </div>
              <p className="text-sm text-muted-foreground">3D 模型</p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <CreateDefaultModelDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        templates={templates}
      />

      {/* Switch template dialog */}
      <Dialog
        open={Boolean(switchTarget)}
        onOpenChange={(o) => {
          if (!o && !updating) {
            setSwitchTarget(null)
            setNewTemplate("")
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>切换指向的模板</DialogTitle>
            <DialogDescription>
              虚拟名称：
              <code className="ml-1 font-mono">
                {switchTarget?.virtualName}
              </code>
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="space-y-2">
              <Label>新模板</Label>
              <Select value={newTemplate} onValueChange={setNewTemplate}>
                <SelectTrigger>
                  <SelectValue placeholder="选择新模板……" />
                </SelectTrigger>
                <SelectContent>
                  {templates.map((t) => (
                    <SelectItem key={t.id} value={t.modelName}>
                      <div className="flex items-center gap-2">
                        <span>{t.modelName}（{t.provider}）</span>
                        {t.hasGroup ? (
                          <Badge className="bg-green-600 text-xs">
                            <Layers className="mr-1 h-3 w-3" />
                            模型组
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-xs">
                            {t.provider}
                          </Badge>
                        )}
                        <span className="text-xs text-muted-foreground">
                          → {t.correspondingModelName}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={updating}
              onClick={() => {
                setSwitchTarget(null)
                setNewTemplate("")
              }}
            >
              取消
            </Button>
            <Button
              disabled={!newTemplate || updating}
              onClick={() => {
                if (!switchTarget || !newTemplate) return
                void runUpdate({
                  rerouteId: switchTarget.rerouteId,
                  newTemplateName: newTemplate,
                })
              }}
            >
              {updating ? (
                <InlineSpinner size="sm" className="mr-2" />
              ) : null}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          variant="destructive"
          title="删除默认模型"
          description={
            <div className="space-y-2 text-sm">
              <p>
                即将删除默认模型{" "}
                <code className="font-mono">{deleteTarget.virtualName}</code>。
              </p>
              <p className="text-destructive">
                删除后 SDK 将无法再使用此虚拟名称调用模型，可能会导致线上应用报错。
              </p>
            </div>
          }
          confirmLabel="确认删除"
          action={() =>
            deleteDefaultModelAction({ rerouteId: deleteTarget.rerouteId })
          }
          successToast="默认模型已删除"
        />
      ) : null}
    </div>
  )
}
