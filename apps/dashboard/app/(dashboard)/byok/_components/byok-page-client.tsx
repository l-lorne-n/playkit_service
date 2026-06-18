"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Switch,
} from "@playkit/ui"
import { Check, ChevronRight, ExternalLink } from "lucide-react"
import { toast } from "sonner"
import type { ByokView, ByokProviderVM } from "../_loaders"
import { setByokKeyAction, disableByokKeyAction, testByokKeyAction } from "../_actions"

// Provider ids that have friendly per-provider copy in i18n.
const KNOWN = new Set(["openai", "anthropic", "google", "deepseek"])
// lobehub icon slug per provider (google → the Gemini mark).
const ICON: Record<string, string> = { google: "gemini" }
// "Where do I find my key?" deep links.
const DOCS: Record<string, string> = {
  openai: "https://platform.openai.com/api-keys",
  anthropic: "https://console.anthropic.com/settings/keys",
  google: "https://aistudio.google.com/apikey",
  deepseek: "https://platform.deepseek.com/api_keys",
}

function iconUrl(id: string) {
  return `https://registry.npmmirror.com/@lobehub/icons-static-svg/latest/files/icons/${ICON[id] ?? id}.svg`
}

export function ByokPageClient({ view }: { view: ByokView }) {
  const t = useTranslations("dashboard.byok")
  const router = useRouter()
  const [target, setTarget] = React.useState<ByokProviderVM | null>(null)

  const name = (p: ByokProviderVM) => (KNOWN.has(p.id) ? t(`providers.${p.id}.name`) : p.displayName)
  const blurb = (p: ByokProviderVM) => (KNOWN.has(p.id) ? t(`providers.${p.id}.models`) : "")

  const connected = view.providers.filter((p) => p.active)
  const available = view.providers.filter((p) => !p.active)

  const Row = (p: ByokProviderVM) => (
    <button
      key={p.id}
      type="button"
      onClick={() => view.canManage && setTarget(p)}
      disabled={!view.canManage}
      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 disabled:cursor-default disabled:hover:bg-transparent"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={iconUrl(p.id)} alt="" className="h-7 w-7 shrink-0 rounded" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{name(p)}</div>
        <div className="truncate text-xs text-muted-foreground">{blurb(p)}</div>
      </div>
      {p.active ? (
        <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-500">
          <Check className="h-3.5 w-3.5" />
          {t("statusConnected")}
        </span>
      ) : (
        <span className="flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground">
          {t("statusConnect")}
          <ChevronRight className="h-4 w-4" />
        </span>
      )}
    </button>
  )

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {!view.canManage && (
        <div className="rounded-md border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          {t("readonlyNotice")}
        </div>
      )}

      {connected.length > 0 && (
        <section className="space-y-2">
          <h2 className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t("connectedSection")}
          </h2>
          <Card className="overflow-hidden">
            <div className="divide-y">{connected.map(Row)}</div>
          </Card>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t("availableSection")}
        </h2>
        <Card className="overflow-hidden">
          <div className="divide-y">{available.map(Row)}</div>
        </Card>
      </section>

      {target && (
        <ProviderDialog
          provider={target}
          providerName={name(target)}
          docsUrl={DOCS[target.id]}
          t={t}
          onClose={() => setTarget(null)}
          onChanged={() => {
            setTarget(null)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

function ProviderDialog({
  provider,
  providerName,
  docsUrl,
  t,
  onClose,
  onChanged,
}: {
  provider: ByokProviderVM
  providerName: string
  docsUrl?: string
  t: ReturnType<typeof useTranslations>
  onClose: () => void
  onChanged: () => void
}) {
  const isConnected = !!provider.active
  const [editing, setEditing] = React.useState(!isConnected)
  const [apiKey, setApiKey] = React.useState("")
  const [exclusive, setExclusive] = React.useState(provider.active?.exclusive ?? false)
  const [testResult, setTestResult] = React.useState<
    null | "ok" | "invalid" | "no_balance" | "unreachable" | "unsupported"
  >(null)
  const [pending, start] = React.useTransition()

  const onTest = () =>
    start(async () => {
      setTestResult(null)
      const r = await testByokKeyAction({ provider: provider.id, apiKey: apiKey.trim() })
      if (r.ok) setTestResult(r.data.verdict)
      else toast.error(r.message)
    })

  const onConnect = () =>
    start(async () => {
      const r = await setByokKeyAction({ provider: provider.id, apiKey: apiKey.trim(), exclusive })
      if (r.ok) {
        toast.success(t("connected", { provider: providerName }))
        onChanged()
      } else {
        toast.error(r.message || t("connectFailed"))
      }
    })

  const onRemove = () =>
    start(async () => {
      const r = await disableByokKeyAction({ provider: provider.id })
      if (r.ok) {
        toast.success(t("removed", { provider: providerName }))
        onChanged()
      } else {
        toast.error(r.message || t("removeFailed"))
      }
    })

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isConnected
              ? t("manageTitle", { provider: providerName })
              : t("connectTitle", { provider: providerName })}
          </DialogTitle>
        </DialogHeader>

        {isConnected && !editing ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{t("connectedBlurb", { provider: providerName })}</p>
            <p className="text-xs text-muted-foreground">
              {provider.active?.exclusive ? t("modeExclusiveActive") : t("modeFallbackActive")}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEditing(true)} disabled={pending}>
                {t("replace")}
              </Button>
              <Button variant="ghost" className="text-destructive" onClick={onRemove} disabled={pending}>
                {t("remove")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{t("connectBlurb", { provider: providerName })}</p>
            {docsUrl && (
              <a
                href={docsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
              >
                {t("findKey")}
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <div className="space-y-1">
              <Label htmlFor="byok-key" className="text-xs">
                {t("apiKeyLabel")}
              </Label>
              <Input
                id="byok-key"
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value)
                  setTestResult(null)
                }}
                placeholder={t("apiKeyPlaceholder")}
              />
            </div>
            {testResult === "ok" && (
              <p className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-500">
                <Check className="h-3.5 w-3.5" />
                {t("testOk")}
              </p>
            )}
            {testResult === "invalid" && <p className="text-xs text-destructive">{t("testInvalid")}</p>}
            {testResult === "no_balance" && (
              <p className="text-xs text-amber-600 dark:text-amber-500">{t("testNoBalance")}</p>
            )}
            {testResult === "unsupported" && (
              <p className="text-xs text-muted-foreground">{t("testUnsupported")}</p>
            )}
            {testResult === "unreachable" && (
              <p className="text-xs text-muted-foreground">{t("testUnreachable")}</p>
            )}
            <p className="text-xs text-muted-foreground">{t("encryptedNote")}</p>

            <div className="flex items-start gap-3 rounded-md border p-3">
              <Switch
                id="byok-exclusive"
                checked={exclusive}
                onCheckedChange={setExclusive}
                disabled={pending}
              />
              <div className="space-y-0.5">
                <Label htmlFor="byok-exclusive" className="text-sm font-medium">
                  {t("exclusiveLabel")}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {exclusive ? t("exclusiveOnHint") : t("exclusiveOffHint")}
                </p>
              </div>
            </div>
          </div>
        )}

        {(!isConnected || editing) && (
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={onClose} disabled={pending}>
              {t("cancel")}
            </Button>
            <Button variant="outline" onClick={onTest} disabled={pending || !apiKey.trim()}>
              {pending ? t("testing") : t("test")}
            </Button>
            <Button onClick={onConnect} disabled={pending || !apiKey.trim()}>
              {pending ? t("connecting") : t("connect")}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
