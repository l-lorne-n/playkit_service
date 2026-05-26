"use client"

import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Button,
  Input,
  Textarea,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Badge,
  ScrollArea,
  LoadingSpinner,
} from "@playkit/ui"
import { Search, Sparkles, AlertCircle, Plus, Check } from "lucide-react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"

type GatewayModel = {
  id: string
  name: string
  description: string | null
  modelType: string
}

type Props = {
  open: boolean
  onOpenChange: (v: boolean) => void
}

/**
 * Request a new model dialog. Lists models from the AI Gateway
 * (`GET /api/gateway-models`), the user picks one (or enters a custom name),
 * then POSTs to `/api/model-requests`.
 *
 * Pure UI port — no unlock concept.
 */
export function RequestModelDialog({ open, onOpenChange }: Props) {
  const t = useTranslations("dashboard.marketplace.request")
  const [loading, setLoading] = React.useState(false)
  const [submitting, setSubmitting] = React.useState(false)
  const [text, setText] = React.useState<GatewayModel[]>([])
  const [image, setImage] = React.useState<GatewayModel[]>([])
  const [search, setSearch] = React.useState("")
  const [selected, setSelected] = React.useState<GatewayModel | null>(null)
  const [reason, setReason] = React.useState("")
  const [remaining, setRemaining] = React.useState(4)
  const [customMode, setCustomMode] = React.useState(false)
  const [customName, setCustomName] = React.useState("")
  const [tab, setTab] = React.useState<"text" | "image">("text")

  React.useEffect(() => {
    if (!open) return
    let cancelled = false

    const fetchModels = async () => {
      setLoading(true)
      try {
        const res = await fetch("/api/gateway-models")
        if (!res.ok) throw new Error()
        const data = await res.json()
        if (cancelled) return
        setText(data.textModels ?? [])
        setImage(data.imageModels ?? [])
      } catch {
        if (!cancelled) toast.error(t("fetchFailed"))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    const fetchRemaining = async () => {
      try {
        const res = await fetch("/api/model-requests")
        if (res.ok) {
          const data = await res.json()
          if (!cancelled) setRemaining(data.remainingCount ?? 4)
        }
      } catch {
        /* ignore */
      }
    }

    fetchModels()
    fetchRemaining()
    return () => {
      cancelled = true
    }
  }, [open, t])

  const list = tab === "text" ? text : image
  const filtered = list.filter((m) => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      m.name.toLowerCase().includes(q) ||
      m.id.toLowerCase().includes(q) ||
      (m.description ?? "").toLowerCase().includes(q)
    )
  })

  const handleSubmit = async () => {
    const payload = customMode
      ? {
          modelId: `custom:${customName.trim()}`,
          modelName: customName.trim(),
          modelType: tab,
          isCustom: true,
          reason: reason.trim() || null,
        }
      : selected
        ? {
            modelId: selected.id,
            modelName: selected.name,
            modelType: selected.modelType,
            isCustom: false,
            reason: reason.trim() || null,
          }
        : null

    if (!payload || !payload.modelName) {
      toast.error(t("pickFirst"))
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch("/api/model-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (res.status === 429) {
        const data = await res.json().catch(() => ({}))
        toast.error(data.message ?? t("rateLimited"))
        return
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error ?? t("submitFailed"))
        return
      }
      toast.success(t("submitted"))
      setSelected(null)
      setCustomName("")
      setReason("")
      setCustomMode(false)
      onOpenChange(false)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-500" />
            {t("title")}
          </DialogTitle>
          <DialogDescription>
            {t("description")}
            {" · "}
            <span className="font-medium">
              {t("remaining", { count: remaining })}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={t("searchPlaceholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8"
                disabled={customMode}
              />
            </div>
            <Button
              variant={customMode ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setCustomMode((v) => !v)
                setSelected(null)
              }}
            >
              <Plus className="mr-1 h-4 w-4" />
              {t("custom")}
            </Button>
          </div>

          {customMode ? (
            <div className="space-y-2 rounded-md border p-3">
              <label className="text-sm font-medium">{t("customNameLabel")}</label>
              <Input
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={t("customNamePlaceholder")}
              />
            </div>
          ) : (
            <Tabs value={tab} onValueChange={(v) => setTab(v as "text" | "image")}>
              <TabsList>
                <TabsTrigger value="text">{t("tabText")}</TabsTrigger>
                <TabsTrigger value="image">{t("tabImage")}</TabsTrigger>
              </TabsList>
              {(["text", "image"] as const).map((value) => (
                <TabsContent key={value} value={value} className="mt-2">
                  <ScrollArea className="h-64 rounded-md border">
                    {loading ? (
                      <div className="flex h-full items-center justify-center py-8">
                        <LoadingSpinner />
                      </div>
                    ) : filtered.length === 0 ? (
                      <div className="flex h-full flex-col items-center justify-center py-8 text-sm text-muted-foreground">
                        <AlertCircle className="mb-2 h-6 w-6" />
                        {t("noResults")}
                      </div>
                    ) : (
                      <div className="divide-y">
                        {filtered.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setSelected(m)}
                            className={`flex w-full items-start gap-3 px-3 py-2 text-left hover:bg-muted/50 ${
                              selected?.id === m.id ? "bg-muted" : ""
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-medium">{m.name}</span>
                                <Badge variant="outline" className="text-[10px]">
                                  {m.modelType}
                                </Badge>
                              </div>
                              {m.description && (
                                <p className="line-clamp-2 text-xs text-muted-foreground">
                                  {m.description}
                                </p>
                              )}
                            </div>
                            {selected?.id === m.id && (
                              <Check className="mt-1 h-4 w-4 flex-shrink-0 text-primary" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                </TabsContent>
              ))}
            </Tabs>
          )}

          <div className="space-y-2">
            <label className="text-sm font-medium">{t("reasonLabel")}</label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("reasonPlaceholder")}
              rows={3}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              {t("cancel")}
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={
                submitting ||
                remaining <= 0 ||
                (customMode ? !customName.trim() : !selected)
              }
            >
              {submitting ? t("submitting") : t("submit")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
