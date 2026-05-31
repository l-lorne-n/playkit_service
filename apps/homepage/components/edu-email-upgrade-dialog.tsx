"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useUser } from "@clerk/nextjs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@playkit/ui/dialog"
import { Button } from "@playkit/ui/button"
import { Input } from "@playkit/ui/input"
import { Label } from "@playkit/ui/label"
import { toast } from "sonner"
import { dashboardUrl } from "@/lib/dashboard-url"

interface EduEmailUpgradeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  userEmail?: string
}

export function EduEmailUpgradeDialog({
  open,
  onOpenChange,
  userEmail,
}: EduEmailUpgradeDialogProps) {
  const [schoolName, setSchoolName] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const router = useRouter()
  const { user } = useUser()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!schoolName.trim()) {
      toast.error("请输入学校名称")
      return
    }

    setIsSubmitting(true)

    try {
      const response = await fetch("/api/edu-upgrade", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          schoolName: schoolName.trim(),
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "提交失败")
      }

      toast.success("恭喜！您已成功升级为开发者")
      onOpenChange(false)

      // Reload user data to refresh Clerk metadata
      if (user) {
        await user.reload()
      }

      // Refresh the router to update server components
      router.refresh()

      // Redirect to dashboard (separate origin) after a short delay
      setTimeout(() => {
        window.location.href = dashboardUrl()
      }, 1000)
    } catch (error) {
      console.error("Error submitting edu upgrade:", error)
      toast.error(error instanceof Error ? error.message : "提交失败，请稍后重试")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>教育邮箱认证</DialogTitle>
          <DialogDescription>
            检测到您使用了教育邮箱 {userEmail && <span className="font-semibold text-blue-600">{userEmail}</span>}，
            请填写您的学校名称以完成开发者认证。
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="schoolName">学校名称</Label>
              <Input
                id="schoolName"
                placeholder="例如：清华大学"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              取消
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "提交中..." : "提交"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
