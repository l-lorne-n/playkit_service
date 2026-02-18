"use client"

import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@playkit/ui/dialog"
import { Input } from "@playkit/ui/input"
import { Label } from "@playkit/ui/label"
import { Button } from "@playkit/ui/button"
import { toast } from "sonner"
import { CloudIcon } from "lucide-react"

interface EditPlatformModelDialogProps {
  endpoint: any
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export function EditPlatformModelDialog({
  endpoint,
  open,
  onOpenChange,
  onSuccess
}: EditPlatformModelDialogProps) {
  const [loading, setLoading] = useState(false)
  const [modelName, setModelName] = useState(endpoint?.model_name || "")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!modelName) {
      toast.error("请输入客户端模型名称")
      return
    }

    setLoading(true)

    try {
      const response = await fetch(`/api/games/${endpoint.game_id}/endpoints/${endpoint.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          modelName: modelName,
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "更新失败")
      }

      toast.success("平台模型配置已更新")
      onSuccess()
      onOpenChange(false)
    } catch (error) {
      console.error("Error updating platform model:", error)
      toast.error(error instanceof Error ? error.message : "更新失败，请重试")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CloudIcon className="h-5 w-5 text-blue-600" />
            编辑平台模型端点
          </DialogTitle>
          <DialogDescription>
            修改平台模型的客户端配置
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 显示实际模型名称（只读） */}
          <div className="space-y-2">
            <Label>实际模型名称</Label>
            <Input
              value={endpoint?.corresponding_model_name || ""}
              disabled
              className="bg-gray-50"
            />
            <p className="text-xs text-gray-500">
              发送给AI服务商的实际模型名称
            </p>
          </div>

          {/* 客户端模型名称 */}
          <div className="space-y-2">
            <Label htmlFor="model-name">
              客户端模型名称 <span className="text-red-500">*</span>
            </Label>
            <Input
              id="model-name"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              placeholder="客户端显示的模型名称"
              required
            />
            <p className="text-xs text-gray-500">
              你可以修改模型名称，不论模型叫什么，它永远会指向同一个实际模型。
            </p>
          </div>

          {/* 提交按钮 */}
          <div className="flex justify-end gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              取消
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "更新中..." : "更新配置"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}