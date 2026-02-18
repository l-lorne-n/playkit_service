"use client"

import type React from "react"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@playkit/ui"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Textarea } from "@playkit/ui"
import { toast } from "sonner"

interface Game {
  id: string
  name: string
  description?: string | null
  user_id?: string
  created_at?: string
  updated_at?: string
}

interface EditGameDialogProps {
  game: Game
  children: React.ReactNode
  isHosted?: boolean
}

export function EditGameDialog({ game, children, isHosted = false }: EditGameDialogProps) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(game.name)
  const [description, setDescription] = useState(game.description || '')
  const [loading, setLoading] = useState(false)
  const [moderationAlertOpen, setModerationAlertOpen] = useState(false)
  const router = useRouter()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    setLoading(true)
    try {
      const response = await fetch(`/api/admin/games/${game.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        if (errorData.code === "MODERATION_FLAGGED") {
          setModerationAlertOpen(true)
          return
        }
        throw new Error(errorData.error || "更新失败")
      }

      const updatedGame = await response.json()
      toast.success("更新成功", {
        description: `游戏 "${updatedGame.name}" 已更新`,
      })

      setOpen(false)
      router.refresh()
    } catch (error) {
      toast.error("更新失败", {
        description: error instanceof Error ? error.message : "未知错误",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen)
    if (newOpen) {
      setName(game.name)
      setDescription(game.description || '')
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger asChild>{children}</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>编辑游戏</DialogTitle>
            <DialogDescription>修改游戏的基本信息</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="name">游戏名称</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="输入游戏名称"
                required
                disabled={isHosted}
              />
            </div>
            <div>
              <Label htmlFor="description">游戏描述</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="输入游戏描述（可选）"
                rows={3}
                disabled={isHosted}
              />
            </div>
            <div className="flex justify-end space-x-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={loading || !name.trim() || isHosted}>
                {loading ? "更新中..." : "更新"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={moderationAlertOpen} onOpenChange={setModerationAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>内容审核未通过</AlertDialogTitle>
            <AlertDialogDescription>
              您输入的内容未通过安全审核，请修改后重试。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setModerationAlertOpen(false)}>
              我知道了
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
