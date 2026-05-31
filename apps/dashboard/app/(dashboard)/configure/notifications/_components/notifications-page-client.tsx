"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { AlertTriangle, Bell, Info, Pencil, Save } from "lucide-react"
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "@/components/dashboard-shell/command-palette"
import { useScrollToHash } from "@/components/dashboard-shell/use-scroll-to-hash"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Separator,
  Switch,
  cn,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import { useAction } from "@playkit/console/hooks"
import { formatDbTimestamp } from "@/lib/date-utils"
import { getLocalizedText } from "@/lib/i18n-utils"
import type { z } from "zod"
import {
  UpdateAlertPrefsSchema,
  type UpdateAlertPrefsInput,
} from "../_schemas"

// zod `.default()` 让 input 可选而 output 必填，FormDialog 的泛型要求两端一致；
// 这里窄化为"调用侧始终提供完整值"的形式，运行时行为不变。
const AlertSchema = UpdateAlertPrefsSchema as unknown as z.ZodType<
  UpdateAlertPrefsInput,
  z.ZodTypeDef,
  UpdateAlertPrefsInput
>
import {
  updateAlertPrefsAction,
  updateNotificationPrefsAction,
} from "../_actions"
import type {
  NotificationHistoryItem,
  NotificationsBundle,
} from "../_types"
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@playkit/ui"

type Props = {
  bundle: NotificationsBundle
}

export function NotificationsPageClient({ bundle }: Props) {
  const t = useTranslations("dashboard.configure.notifications")
  const tShell = useTranslations("dashboard.shell.sidebar")
  const router = useRouter()
  const [alertOpen, setAlertOpen] = React.useState(false)

  useScrollToHash()

  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    const group = tShell("configure.notifications")
    const parentPath = [
      tShell("group.configure"),
      tShell("configure.notifications"),
    ]
    const mk = (
      slug: string,
      label: string,
      keywords: string[],
    ): PaletteItem => ({
      id: `nav:/configure/notifications#${slug}`,
      label,
      group,
      parentPath,
      kind: "navigate",
      keywords,
      onSelect: () => router.push(`/configure/notifications#${slug}`),
    })
    return [
      mk("alerts", "Alert preferences", [
        "alert",
        "webhook",
        "email",
        "budget",
        "spend",
        "threshold",
        "告警",
        "邮件",
        "预算",
        "阈值",
      ]),
      mk("prefs", "Notification channels", [
        "notification",
        "preferences",
        "billing",
        "dev gifts",
        "model availability",
        "通知",
        "偏好",
        "账单",
      ]),
      mk("history", "Notification history", [
        "history",
        "log",
        "notifications",
        "历史",
        "记录",
        "通知历史",
      ]),
    ]
  }, [router, tShell])

  // palette registration: surface Notifications sub-sections in Cmd+K
  useCommandPaletteExtras("configure-notifications", paletteItems)

  return (
    <div className="space-y-4">
      <AlertPrefsCard
        bundle={bundle}
        t={t}
        onEdit={() => setAlertOpen(true)}
      />
      <NotificationPrefsCard bundle={bundle} t={t} />
      <HistoryCard history={bundle.history} t={t} />

      <FormDialog<UpdateAlertPrefsInput, { id: string }>
        open={alertOpen}
        onOpenChange={setAlertOpen}
        title={t("alerts.dialog.title")}
        description={t("alerts.dialog.desc")}
        schema={AlertSchema}
        defaultValues={{
          channelId: bundle.channelId,
          webhookUrl: bundle.alerts.webhookUrl,
          email: bundle.alerts.email,
          spendThresholdUsd: bundle.alerts.spendThresholdUsd,
          dailyBudgetUsd: bundle.alerts.dailyBudgetUsd,
        }}
        action={updateAlertPrefsAction}
        submitLabel={t("alerts.dialog.save")}
        successToast={t("alerts.dialog.success")}
      >
        {(form) => (
          <>
            <FormField
              control={form.control}
              name="webhookUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("alerts.fields.webhook")}</FormLabel>
                  <FormControl>
                    <Input placeholder="https://example.com/hook" {...field} />
                  </FormControl>
                  <FormDescription>{t("alerts.fields.webhookHint")}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("alerts.fields.email")}</FormLabel>
                  <FormControl>
                    <Input type="email" placeholder="ops@example.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="spendThresholdUsd"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("alerts.fields.spendThreshold")}</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>{t("alerts.fields.spendHint")}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="dailyBudgetUsd"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("alerts.fields.dailyBudget")}</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" min="0" {...field} />
                    </FormControl>
                    <FormDescription>{t("alerts.fields.dailyHint")}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </>
        )}
      </FormDialog>
    </div>
  )
}

function AlertPrefsCard({
  bundle,
  t,
  onEdit,
}: {
  bundle: NotificationsBundle
  t: ReturnType<typeof useTranslations>
  onEdit: () => void
}) {
  const { alerts, isModifiable } = bundle
  const hasAny =
    alerts.webhookUrl.length > 0 ||
    alerts.email.length > 0 ||
    alerts.spendThresholdUsd > 0 ||
    alerts.dailyBudgetUsd > 0
  return (
    <Card id="alerts" tabIndex={-1}>
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-4 w-4" />
            {t("alerts.title")}
          </CardTitle>
          <CardDescription>{t("alerts.desc")}</CardDescription>
        </div>
        {isModifiable ? (
          <Button variant="outline" size="sm" onClick={onEdit}>
            <Pencil className="mr-1 h-3.5 w-3.5" />
            {t("alerts.edit")}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {!hasAny ? (
          <p className="text-muted-foreground">{t("alerts.empty")}</p>
        ) : (
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <KV label={t("alerts.fields.webhook")} value={alerts.webhookUrl || "—"} />
            <KV label={t("alerts.fields.email")} value={alerts.email || "—"} />
            <KV
              label={t("alerts.fields.spendThreshold")}
              value={alerts.spendThresholdUsd > 0 ? `$${alerts.spendThresholdUsd.toFixed(2)}` : "—"}
            />
            <KV
              label={t("alerts.fields.dailyBudget")}
              value={alerts.dailyBudgetUsd > 0 ? `$${alerts.dailyBudgetUsd.toFixed(2)}` : "—"}
            />
          </dl>
        )}
      </CardContent>
    </Card>
  )
}

function KV({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5 truncate text-sm tabular-nums">{value}</dd>
    </div>
  )
}

function NotificationPrefsCard({
  bundle,
  t,
}: {
  bundle: NotificationsBundle
  t: ReturnType<typeof useTranslations>
}) {
  const [state, setState] = React.useState(bundle.prefs)

  const { run, isPending } = useAction(updateNotificationPrefsAction, {
    successToast: t("prefs.success"),
    errorToast: true,
  })

  async function toggle(key: keyof typeof state, next: boolean) {
    const optimistic = { ...state, [key]: next }
    setState(optimistic)
    const r = await run({
      channelId: bundle.channelId,
      devGifts: optimistic.devGifts,
      billing: optimistic.billing,
      modelAvailability: optimistic.modelAvailability,
    })
    if (!r.ok) setState(bundle.prefs)
  }

  return (
    <Card id="prefs" tabIndex={-1}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Bell className="h-4 w-4" />
          {t("prefs.title")}
        </CardTitle>
        <CardDescription>{t("prefs.desc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <PrefRow
          label={t("prefs.devGifts.label")}
          hint={t("prefs.devGifts.hint")}
          checked={state.devGifts}
          disabled={!bundle.isModifiable || isPending}
          onToggle={(v) => toggle("devGifts", v)}
        />
        <Separator />
        <PrefRow
          label={t("prefs.billing.label")}
          hint={t("prefs.billing.hint")}
          checked={state.billing}
          disabled={!bundle.isModifiable || isPending}
          onToggle={(v) => toggle("billing", v)}
        />
        <Separator />
        <PrefRow
          label={t("prefs.modelAvailability.label")}
          hint={t("prefs.modelAvailability.hint")}
          checked={state.modelAvailability}
          disabled={!bundle.isModifiable || isPending}
          onToggle={(v) => toggle("modelAvailability", v)}
        />
      </CardContent>
    </Card>
  )
}

function PrefRow({
  label,
  hint,
  checked,
  disabled,
  onToggle,
}: {
  label: string
  hint: string
  checked: boolean
  disabled?: boolean
  onToggle: (next: boolean) => void
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <Label className="text-sm font-medium">{label}</Label>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <Switch
        checked={checked}
        onCheckedChange={onToggle}
        disabled={disabled}
      />
    </div>
  )
}

function HistoryCard({
  history,
  t,
}: {
  history: NotificationHistoryItem[]
  t: ReturnType<typeof useTranslations>
}) {
  const locale = useLocale()
  return (
    <Card id="history" tabIndex={-1}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Info className="h-4 w-4" />
          {t("history.title")}
        </CardTitle>
        <CardDescription>{t("history.desc")}</CardDescription>
      </CardHeader>
      <CardContent>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("history.empty")}</p>
        ) : (
          <ul className="space-y-2">
            {history.map((n) => (
              <li
                key={n.id}
                className="flex items-start gap-2 rounded-md border bg-muted/30 p-2 text-sm"
              >
                <Badge
                  variant={
                    n.type === "error"
                      ? "destructive"
                      : n.type === "warning"
                        ? "outline"
                        : "secondary"
                  }
                  className={cn(
                    "shrink-0",
                    n.type === "warning" &&
                      "border-amber-400 text-amber-600 dark:text-amber-300",
                  )}
                >
                  {t(`history.type.${n.type}`)}
                </Badge>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-medium">
                      {getLocalizedText(n.title, locale)}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {formatDbTimestamp(n.createdAt)}
                    </span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {getLocalizedText(n.message, locale)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
