"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from "@playkit/ui"
import { KeyRound, CheckCircle2 } from "lucide-react"
import { toast } from "sonner"
import type { ByokView, ByokProviderVM } from "../_loaders"
import { setByokKeyAction, disableByokKeyAction } from "../_actions"

export function ByokPageClient({ view }: { view: ByokView }) {
  const t = useTranslations("dashboard.configure.byok")
  const router = useRouter()
  const [editing, setEditing] = React.useState<ByokProviderVM | null>(null)

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>

      {!view.canManage && (
        <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
          {t("readonlyNotice")}
        </div>
      )}

      <div className="space-y-3">
        {view.providers.map((p) => (
          <Card key={p.id}>
            <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-muted-foreground" />
                <div>
                  <CardTitle className="text-base">{p.displayName}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {t("coversModels", { count: p.models.length })}
                  </p>
                </div>
              </div>
              {p.active ? (
                <Badge variant="secondary" className="gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  {t("statusActive")}
                </Badge>
              ) : (
                <Badge variant="outline">{t("statusNotSet")}</Badge>
              )}
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                {p.active
                  ? p.active.expiresAt
                    ? t("expiresOn", { date: new Date(p.active.expiresAt).toLocaleDateString() })
                    : t("noExpiry")
                  : t("usePlatformKey")}
              </p>
              {view.canManage && (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setEditing(p)}>
                    {p.active ? t("rotate") : t("add")}
                  </Button>
                  {p.active && (
                    <RemoveButton provider={p.id} onDone={() => router.refresh()} t={t} />
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {editing && (
        <SetKeyDialog
          provider={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            router.refresh()
          }}
          t={t}
        />
      )}
    </div>
  )
}

function RemoveButton({
  provider,
  onDone,
  t,
}: {
  provider: string
  onDone: () => void
  t: ReturnType<typeof useTranslations>
}) {
  const [pending, start] = React.useTransition()
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await disableByokKeyAction({ provider })
          if (r.ok) {
            toast.success(t("removed"))
            onDone()
          } else {
            toast.error(r.message || t("removeFailed"))
          }
        })
      }
    >
      {t("remove")}
    </Button>
  )
}

function SetKeyDialog({
  provider,
  onClose,
  onSaved,
  t,
}: {
  provider: ByokProviderVM
  onClose: () => void
  onSaved: () => void
  t: ReturnType<typeof useTranslations>
}) {
  const [apiKey, setApiKey] = React.useState("")
  const [pending, start] = React.useTransition()

  const submit = () => {
    if (!apiKey.trim()) return
    start(async () => {
      const r = await setByokKeyAction({ provider: provider.id, apiKey: apiKey.trim() })
      if (r.ok) {
        toast.success(t("saved"))
        onSaved()
      } else {
        toast.error(r.message || t("saveFailed"))
      }
    })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogTitle", { provider: provider.displayName })}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {t("dialogDescription", { provider: provider.displayName })}
          </p>
          <div className="space-y-1">
            <Label htmlFor="byok-key" className="text-xs">
              {t("apiKeyLabel")}
            </Label>
            <Input
              id="byok-key"
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={t("apiKeyPlaceholder")}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            {t("cancel")}
          </Button>
          <Button onClick={submit} disabled={pending || !apiKey.trim()}>
            {pending ? t("saving") : t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
