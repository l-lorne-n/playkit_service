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
  Label,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  cn,
} from "@playkit/ui"

// Source of truth: packages/db/src/operations/channel-types.ts
// (DISTRIBUTION_CHANNELS). Inlined here so this client component doesn't pull
// @playkit/db's server code into the browser bundle.
const DISTRIBUTION_CHANNELS = [
  "standalone",
  "steam_release",
  "steam_demo",
  "steam_playtest",
] as const
type Channel = (typeof DISTRIBUTION_CHANNELS)[number]

export interface ExistingChannel {
  id: string
  name: string
  channelType: string | null
}

/**
 * Controlled "add 渠道/channel" modal — replaces the old `/new?title=` route.
 * Posts to `POST /api/titles/[titleId]/channels`, optionally syncing config
 * from an existing channel.
 */
export function CreateChannelDialog({
  open,
  onOpenChange,
  titleId,
  existingChannels,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  titleId: string | undefined
  existingChannels: ExistingChannel[]
  onCreated: (game: { id: string }) => void
}) {
  const t = useTranslations("dashboard.createChannel")
  const tc = useTranslations("dashboard.channels")
  const td = useTranslations("dashboard.channelDesc")

  const used = new Set(existingChannels.map((c) => c.channelType))
  const available = DISTRIBUTION_CHANNELS.filter((c) => !used.has(c))

  const [selected, setSelected] = React.useState<Channel | "">("")
  const [enableSync, setEnableSync] = React.useState(false)
  const [syncFrom, setSyncFrom] = React.useState("")
  const [loading, setLoading] = React.useState(false)

  React.useEffect(() => {
    if (open) {
      setSelected(available[0] ?? "")
      setSyncFrom(existingChannels[0]?.id ?? "")
      setEnableSync(false)
      setLoading(false)
    }
    // Only re-seed on open toggle; `available`/`existingChannels` are derived
    // from props that are stable while the dialog is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!titleId || !selected) return
    setLoading(true)
    try {
      const res = await fetch(`/api/titles/${titleId}/channels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelType: selected,
          syncFromGameId: enableSync ? syncFrom || null : null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || t("createFailed"))
      }
      toast.success(t("success"))
      onOpenChange(false)
      onCreated(data.game)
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
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("dialogDescription")}</DialogDescription>
        </DialogHeader>

        {available.length === 0 ? (
          <div className="py-4 text-sm text-muted-foreground">
            {t("allChannelsUsed")}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-3">
              <Label>{t("selectChannelType")}</Label>
              <RadioGroup
                value={selected}
                onValueChange={(v) => setSelected(v as Channel)}
                className="grid gap-2 sm:grid-cols-2"
              >
                {available.map((c) => (
                  <Label
                    key={c}
                    htmlFor={`create-channel-${c}`}
                    className={cn(
                      "flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-sm font-normal transition-colors",
                      selected === c
                        ? "border-primary bg-primary/5"
                        : "border-input hover:bg-muted/50",
                    )}
                  >
                    <RadioGroupItem
                      id={`create-channel-${c}`}
                      value={c}
                      className="mt-0.5"
                    />
                    <span className="min-w-0">
                      <span className="block font-medium">{tc(c)}</span>
                      <span className="block text-xs text-muted-foreground">
                        {td(c)}
                      </span>
                    </span>
                  </Label>
                ))}
              </RadioGroup>
            </div>

            {existingChannels.length > 0 ? (
              <div className="space-y-3 border-t pt-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="space-y-0.5">
                    <Label htmlFor="create-channel-sync">{t("syncConfig")}</Label>
                    <span className="block text-xs text-muted-foreground">
                      {t("syncConfigDesc")}
                    </span>
                  </span>
                  <Switch
                    id="create-channel-sync"
                    checked={enableSync}
                    onCheckedChange={setEnableSync}
                  />
                </div>
                {enableSync ? (
                  <div className="space-y-1.5">
                    <Label>{t("syncSourceLabel")}</Label>
                    <Select value={syncFrom} onValueChange={setSyncFrom}>
                      <SelectTrigger>
                        <SelectValue placeholder={t("syncSourcePlaceholder")} />
                      </SelectTrigger>
                      <SelectContent>
                        {existingChannels.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
              </div>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                {t("cancel")}
              </Button>
              <Button type="submit" disabled={loading || !selected}>
                {loading ? t("creating") : t("createChannelBtn")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
