"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Textarea,
} from "@playkit/ui"

export interface CreatedTitle {
  title: { id: string }
  game: { id: string; name: string }
}

/**
 * Controlled "create 作品/title" modal — replaces the old `/new` page route.
 * Posts to `POST /api/titles` (which creates the title + its first standalone
 * channel) and hands the result back so the host can refresh + select it.
 */
export function CreateTitleDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (result: CreatedTitle) => void
}) {
  const t = useTranslations("dashboard.createGame")
  const [name, setName] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [loading, setLoading] = React.useState(false)

  // Reset fields each time the dialog (re)opens.
  React.useEffect(() => {
    if (open) {
      setName("")
      setDescription("")
      setLoading(false)
    }
  }, [open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setLoading(true)
    try {
      const res = await fetch("/api/titles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (data?.code === "MODERATION_FLAGGED") {
          toast.error(t("moderationFailed"), {
            description: t("moderationFailedDesc"),
          })
          return
        }
        throw new Error(data?.error || t("createFailed"))
      }
      toast.success(t("createSuccess"), {
        description: t("createSuccessDesc", {
          name: data.game?.name ?? name.trim(),
        }),
      })
      onOpenChange(false)
      onCreated(data as CreatedTitle)
    } catch (error) {
      toast.error(t("createFailed"), {
        description: error instanceof Error ? error.message : t("unknownError"),
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="create-title-name">{t("gameName")}</Label>
            <Input
              id="create-title-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("gameNamePlaceholder")}
              autoFocus
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="create-title-desc">{t("gameDescription")}</Label>
            <Textarea
              id="create-title-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("gameDescPlaceholder")}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={loading || !name.trim()}>
              {loading ? t("creating") : t("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
