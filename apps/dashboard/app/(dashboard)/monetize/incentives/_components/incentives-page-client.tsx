"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  InlineSpinner,
  Input,
  Separator,
  Switch,
} from "@playkit/ui"
import { Gift, Lock } from "lucide-react"
import { useAction } from "@playkit/console/hooks"
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "@/components/dashboard-shell/command-palette"
import { useScrollToHash } from "@/components/dashboard-shell/use-scroll-to-hash"
import { ChannelPicker } from "../../_lib/no-channel"
import type { IncentivesBundle } from "../_types"
import { setIncentivesAction } from "../_actions"

type Props = {
  bundle: IncentivesBundle
  channels: { id: string; name: string; channelType: string | null }[]
}

export function IncentivesPageClient({ bundle, channels }: Props) {
  const t = useTranslations("dashboard.monetize.currency")
  const tShell = useTranslations("dashboard.shell.sidebar")
  const router = useRouter()

  const [welcomeEnabled, setWelcomeEnabled] = React.useState(
    bundle.welcomeBonusEnabled,
  )
  const [welcomeUsd, setWelcomeUsd] = React.useState<string>(
    String(bundle.welcomeBonusUsd),
  )
  const [dailyEnabled, setDailyEnabled] = React.useState(
    bundle.dailyBonusEnabled,
  )
  const [dailyUsd, setDailyUsd] = React.useState<string>(
    String(bundle.dailyBonusUsd),
  )

  React.useEffect(() => {
    setWelcomeEnabled(bundle.welcomeBonusEnabled)
    setWelcomeUsd(String(bundle.welcomeBonusUsd))
    setDailyEnabled(bundle.dailyBonusEnabled)
    setDailyUsd(String(bundle.dailyBonusUsd))
  }, [bundle])

  const { run, isPending } = useAction(setIncentivesAction, {
    successToast: t("saveSuccess"),
    errorToast: true,
  })

  useScrollToHash()

  // palette registration: surface Incentives sub-sections in Cmd+K
  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    const group = tShell("monetize.incentives")
    const parentPath = [
      tShell("group.monetize"),
      tShell("monetize.incentives"),
    ]
    const mk = (
      slug: string,
      label: string,
      keywords: string[],
    ): PaletteItem => ({
      id: `nav:/monetize/incentives#${slug}`,
      label,
      group,
      parentPath,
      kind: "navigate",
      keywords,
      onSelect: () => router.push(`/monetize/incentives#${slug}`),
    })
    return [
      mk("welcome-bonus", "Welcome bonus", [
        "welcome",
        "bonus",
        "incentives",
        "reward",
        "新人",
        "欢迎",
        "奖励",
        "激励",
      ]),
      mk("daily-bonus", "Daily bonus", [
        "daily",
        "bonus",
        "reward",
        "每日",
        "签到",
        "奖励",
      ]),
    ]
  }, [router, tShell])
  useCommandPaletteExtras("monetize-incentives", paletteItems)

  const numericRate = bundle.usdToDisplayRate
  const numericWelcome = Number(welcomeUsd) || 0
  const numericDaily = Number(dailyUsd) || 0

  const hasChanges =
    welcomeEnabled !== bundle.welcomeBonusEnabled ||
    numericWelcome !== bundle.welcomeBonusUsd ||
    dailyEnabled !== bundle.dailyBonusEnabled ||
    numericDaily !== bundle.dailyBonusUsd

  const onSave = () => {
    if (!bundle.isModifiable) return
    void run({
      channelId: bundle.channelId,
      welcomeBonusEnabled: welcomeEnabled,
      welcomeBonusUsd: numericWelcome,
      dailyBonusEnabled: dailyEnabled,
      dailyBonusUsd: numericDaily,
    })
  }

  return (
    <div className="space-y-4">
      <ChannelPicker channels={channels} currentChannelId={bundle.channelId} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Gift className="h-5 w-5" />
            {t("welcome.title")}
          </CardTitle>
          <CardDescription>{t("welcome.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {!bundle.isModifiable ? (
            <Alert>
              <Lock className="h-4 w-4" />
              <AlertDescription>{t("readOnlyNotice")}</AlertDescription>
            </Alert>
          ) : null}

          {/* Welcome bonus */}
          <div id="welcome-bonus">
            <BonusField
              enabled={welcomeEnabled}
              amount={welcomeUsd}
              onEnabledChange={setWelcomeEnabled}
              onAmountChange={setWelcomeUsd}
              disabled={!bundle.isModifiable || isPending}
              title={t("welcome.title")}
              description={t("welcome.description")}
              previewLabel={t("welcome.preview")}
              unit={t("rate.unit")}
              rate={numericRate}
              billingMode={bundle.billingMode}
            />
          </div>

          <Separator />

          {/* Daily bonus */}
          <div id="daily-bonus">
            <BonusField
              enabled={dailyEnabled}
              amount={dailyUsd}
              onEnabledChange={setDailyEnabled}
              onAmountChange={setDailyUsd}
              disabled={!bundle.isModifiable || isPending}
              title={t("daily.title")}
              description={t("daily.description")}
              previewLabel={t("daily.preview")}
              unit={t("rate.unit")}
              rate={numericRate}
              billingMode={bundle.billingMode}
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              onClick={onSave}
              disabled={!bundle.isModifiable || !hasChanges || isPending}
            >
              {isPending ? <InlineSpinner size="sm" className="mr-2" /> : null}
              {t("save")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function BonusField({
  enabled,
  amount,
  onEnabledChange,
  onAmountChange,
  disabled,
  title,
  description,
  previewLabel,
  unit,
  rate,
  billingMode,
}: {
  enabled: boolean
  amount: string
  onEnabledChange: (v: boolean) => void
  onAmountChange: (v: string) => void
  disabled: boolean
  title: string
  description: string
  previewLabel: string
  unit: string
  rate: number
  billingMode: "on_demand" | "iap" | "free"
}) {
  const numeric = Number(amount) || 0
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Gift className="h-4 w-4 text-muted-foreground" />
          <div>
            <h3 className="text-sm font-semibold">{title}</h3>
            <p className="text-xs text-muted-foreground">{description}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Switch
            checked={enabled}
            onCheckedChange={onEnabledChange}
            disabled={disabled}
            aria-label={title}
          />
        </div>
      </div>
      {enabled ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border p-3">
          <span className="text-sm text-muted-foreground">$</span>
          <Input
            type="number"
            min={0}
            step={0.01}
            value={amount}
            onChange={(e) => onAmountChange(e.target.value)}
            disabled={disabled}
            className="w-28"
          />
          <span className="text-xs text-muted-foreground">USD</span>
          <span className="ml-auto text-xs text-muted-foreground">
            {previewLabel}: {Math.round(numeric * rate)} {unit}
          </span>
        </div>
      ) : null}
      {billingMode === "free" ? (
        <p className="text-[11px] text-muted-foreground italic">
          {/* Note that developers still see the bonus field even in 'free' mode; it costs their wallet. */}
        </p>
      ) : null}
    </section>
  )
}
