"use client"

import * as React from "react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Checkbox,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@playkit/ui"
import { toast } from "sonner"
import type { ModelGroupRow } from "../_types"
import { deactivateGroupAction } from "../_actions"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  group: ModelGroupRow
  allGroups: ModelGroupRow[]
}

export function DeactivateGroupDialog({
  open,
  onOpenChange,
  group,
  allGroups,
}: Props) {
  const [createReroute, setCreateReroute] = React.useState(false)
  const [targetModelName, setTargetModelName] = React.useState("")
  const [reason, setReason] = React.useState("")
  const [pending, setPending] = React.useState(false)

  const otherGroups = allGroups.filter(
    (g) => g.groupId !== group.groupId && g.deletedAt == null,
  )

  const handleConfirm = async () => {
    setPending(true)
    const r = await deactivateGroupAction({
      groupId: group.groupId,
      createReroute,
      targetModelName: createReroute ? targetModelName : undefined,
      rerouteReason: createReroute ? reason : undefined,
    })
    setPending(false)
    if (r.ok) {
      toast.success(
        createReroute && targetModelName
          ? "模型组已停用，重路由已创建"
          : "模型组已停用",
      )
      onOpenChange(false)
    } else {
      toast.error(r.message ?? "停用失败")
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>停用模型组「{group.modelName}」</AlertDialogTitle>
          <AlertDialogDescription>
            停用后该模型组下所有 Provider
            将停止接收流量。SDK 中使用该模型的请求将失败。
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex items-center gap-2">
            <Checkbox
              id="create-reroute"
              checked={createReroute}
              onCheckedChange={(v) => setCreateReroute(v === true)}
            />
            <Label htmlFor="create-reroute">创建重路由到替代模型</Label>
          </div>

          {createReroute && (
            <div className="space-y-3 pl-6">
              <div className="space-y-1.5">
                <Label>目标模型</Label>
                <Select value={targetModelName} onValueChange={setTargetModelName}>
                  <SelectTrigger>
                    <SelectValue placeholder="选择替代模型" />
                  </SelectTrigger>
                  <SelectContent>
                    {otherGroups.map((g) => (
                      <SelectItem key={g.groupId} value={g.modelName}>
                        {g.modelName}（{g.modelType}）
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>原因（可选）</Label>
                <Textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="例如：模型服务质量下降，临时切换到替代方案"
                  rows={2}
                />
              </div>
            </div>
          )}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>取消</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={pending || (createReroute && !targetModelName)}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {pending ? "处理中…" : "确认停用"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
