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
import { motion } from "framer-motion"
import { useTranslations } from "next-intl"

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
  isHosted?: boolean // Added
}

export function EditGameDialog({ game, children, isHosted = false }: EditGameDialogProps) {
  const t = useTranslations("dashboard.editGame")
  // Default to false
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
      const response = await fetch(`/api/games/${game.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        // Check for moderation error
        if (errorData.code === "MODERATION_FLAGGED") {
          setModerationAlertOpen(true)
          return
        }
        throw new Error(errorData.error || t("updateFailed"))
      }

      const updatedGame = await response.json()
      toast.success(t("updateSuccess"), {
        description: t("updateSuccessDesc", { name: updatedGame.name }),
      })

      setOpen(false)
      router.refresh()
    } catch (error) {
      toast.error(t("updateFailed"), {
        description: error instanceof Error ? error.message : t("unknownError"),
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
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ backdropFilter: 'blur(10px)' }}
          >
            <DialogHeader>
              <DialogTitle>{t("title")}</DialogTitle>
              <DialogDescription>{t("description")}</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="name">{t("gameName")}</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("gameNamePlaceholder")}
                  required
                  disabled={isHosted}
                />
              </div>
              <div>
                <Label htmlFor="description">{t("gameDescription")}</Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t("gameDescPlaceholder")}
                  rows={3}
                  disabled={isHosted}
                />
              </div>
            <div className="flex justify-end space-x-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {t("cancel")}
              </Button>
              <Button type="submit" disabled={loading || !name.trim() || isHosted}>
                {" "}
                {/* Disable if hosted */}
                {loading ? t("updating") : t("update")}
              </Button>
            </div>
            </form>
          </motion.div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={moderationAlertOpen} onOpenChange={setModerationAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("moderationFailed")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("moderationFailedDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setModerationAlertOpen(false)}>
              {t("understood")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
