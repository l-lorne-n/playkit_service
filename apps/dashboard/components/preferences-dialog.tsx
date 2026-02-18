"use client"

import { useState, useEffect } from "react"
import { useTranslations } from "next-intl"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from "@playkit/ui/dialog"
import { Button } from "@playkit/ui/button"
import { Label } from "@playkit/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui/select"
import { RefreshCw } from "lucide-react"
import { toast } from "sonner"

interface PreferencesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave?: (engine: string) => void
}

const engineOptions = [
  { value: "unity", label: "Unity" },
  { value: "javascript", label: "JavaScript / Web" },
  { value: "godot", label: "Godot" },
  { value: "unreal", label: "Unreal Engine" },
]

export function PreferencesDialog({
  open,
  onOpenChange,
  onSave
}: PreferencesDialogProps) {
  const t = useTranslations("dashboard.preferences")
  const [loading, setLoading] = useState(false)
  const [fetching, setFetching] = useState(true)
  const [selectedEngine, setSelectedEngine] = useState<string>("")

  // 获取当前偏好
  useEffect(() => {
    if (open) {
      fetchPreferences()
    }
  }, [open])

  const fetchPreferences = async () => {
    setFetching(true)
    try {
      const response = await fetch("/api/user/preferences")
      const data = await response.json()
      if (data.success && data.preferredEngine) {
        setSelectedEngine(data.preferredEngine)
      }
    } catch (error) {
      console.error("Failed to fetch preferences:", error)
    } finally {
      setFetching(false)
    }
  }

  const handleSave = async () => {
    if (!selectedEngine) return

    setLoading(true)
    try {
      const response = await fetch("/api/user/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredEngine: selectedEngine })
      })

      const data = await response.json()

      if (data.success) {
        toast.success(t("saveSuccess"))
        onSave?.(selectedEngine)
        onOpenChange(false)
      } else {
        toast.error(data.error || t("saveFailed"))
      }
    } catch (error) {
      console.error("Failed to save preferences:", error)
      toast.error(t("saveFailed"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
        </DialogHeader>

        <div className="py-4 space-y-4">
          {fetching ? (
            <div className="flex items-center justify-center py-4">
              <RefreshCw className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="engine-select">{t("engineLabel")}</Label>
              <Select value={selectedEngine} onValueChange={setSelectedEngine}>
                <SelectTrigger id="engine-select">
                  <SelectValue placeholder={t("selectEngine")} />
                </SelectTrigger>
                <SelectContent>
                  {engineOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            {t("cancel")}
          </Button>
          <Button onClick={handleSave} disabled={!selectedEngine || loading}>
            {loading && <RefreshCw className="w-4 h-4 mr-2 animate-spin" />}
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
