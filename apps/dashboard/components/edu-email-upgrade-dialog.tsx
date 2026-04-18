"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useUser } from "@clerk/nextjs"
import { useTranslations } from "next-intl"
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
  const t = useTranslations("dashboard.eduUpgrade")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!schoolName.trim()) {
      toast.error(t("schoolNameRequired"))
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
        throw new Error(data.error || t("submitFailed"))
      }

      toast.success(t("upgradeSuccess"))
      onOpenChange(false)

      // Reload user data to refresh Clerk metadata
      if (user) {
        await user.reload()
      }

      // Refresh the router to update server components
      router.refresh()

      // Redirect to dashboard after a short delay
      setTimeout(() => {
        window.location.href = "/"
      }, 1000)
    } catch (error) {
      console.error("Error submitting edu upgrade:", error)
      toast.error(error instanceof Error ? error.message : t("submitFailedRetry"))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {t.rich("description", {
              email: () => userEmail ? <span className="font-semibold text-blue-600">{userEmail}</span> : null,
            })}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="schoolName">{t("schoolNameLabel")}</Label>
              <Input
                id="schoolName"
                placeholder={t("schoolNamePlaceholder")}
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
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t("submitting") : t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
