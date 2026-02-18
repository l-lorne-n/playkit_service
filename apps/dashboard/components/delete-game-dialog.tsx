"use client"

import { useState } from "react"
import { Button } from "@playkit/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@playkit/ui/alert-dialog"
import { Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"

interface Game {
  id: string
  name: string
  is_suspended: boolean
  is_hosted: boolean
}

interface DeleteGameDialogProps {
  game: Game
  onDeleted?: () => void
  disabled?: boolean
  children: React.ReactNode
}

export function DeleteGameDialog({ game, onDeleted, disabled = false, children }: DeleteGameDialogProps) {
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  const handleDelete = async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/games/${game.id}`, {
        method: "DELETE",
      })

      if (!response.ok) {
        const errorData = await response.json()
        let errorMessage = errorData.error || "删除游戏失败"
        
        // Handle specific error messages
        if (errorData.code === "GAME_SUSPENDED") {
          errorMessage = "无法删除已暂停的游戏，请联系客服处理"
        } else if (errorData.code === "GAME_HOSTED") {
          errorMessage = "无法删除平台托管的游戏，请联系客服处理"
        }
        
        throw new Error(errorMessage)
      }

      toast.success("删除成功", { description: `游戏 "${game.name}" 已删除` })

      // 安全地调用回调函数
      if (typeof onDeleted === "function") {
        onDeleted()
      } else {
        // 备用刷新机制
        router.refresh()
      }
    } catch (error) {
      console.error("Failed to delete game:", error)
      toast.error("删除失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setLoading(false)
    }
  }

  const getWarningMessage = () => {
    if (game.is_suspended) {
      return "此游戏已被暂停，无法删除。如需删除请联系运营同学。"
    }
    if (game.is_hosted) {
      return "此游戏已被平台托管，无法删除。如需删除请联系运营同学。"
    }
    return `确定要删除游戏 "${game.name}" 吗？`
  }

  const canDelete = !game.is_suspended && !game.is_hosted

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild disabled={loading || disabled}>
        {children}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          style={{ backdropFilter: 'blur(10px)' }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              {canDelete ? "确认删除游戏" : "无法删除游戏"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {getWarningMessage()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            {canDelete && (
              <AlertDialogAction 
                onClick={handleDelete} 
                disabled={loading}
                className="bg-red-600 hover:bg-red-700"
              >
                {loading ? "删除中..." : "删除"}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </motion.div>
      </AlertDialogContent>
    </AlertDialog>
  )
}