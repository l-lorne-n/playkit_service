"use client"

import * as React from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  InlineSpinner,
  RadioGroup,
  RadioGroupItem,
  Label,
  Separator,
} from "@playkit/ui"
import {
  AlertTriangle,
  Coins,
  CreditCard,
  Gift,
  PackageOpen,
  Wallet,
} from "lucide-react"
import { useAction } from "@playkit/console/hooks"
import { ChannelPicker } from "../../_lib/no-channel"
import type {
  BillingMode,
  BillingModeBundle,
  BillingTo,
  ChannelListItem,
} from "../_types"
import { setBillingModeAction } from "../_actions"

type Props = {
  bundle: BillingModeBundle
  channels: ChannelListItem[]
}

type PayerOption = "player" | "developer"

const BILLING_MODES: BillingMode[] = ["on_demand", "iap", "free"]

export function ModePageClient({ bundle, channels }: Props) {
  const t = useTranslations("dashboard.monetize.mode")
  const [payer, setPayer] = React.useState<PayerOption>(bundle.billingTo)
  const [mode, setMode] = React.useState<BillingMode>(bundle.billingMode)

  React.useEffect(() => {
    setPayer(bundle.billingTo)
    setMode(bundle.billingMode)
  }, [bundle.billingTo, bundle.billingMode, bundle.channelId])

  const { run, isPending } = useAction(setBillingModeAction, {
    successToast: t("saveSuccess"),
    errorToast: true,
  })

  const hasChanges = payer !== bundle.billingTo || mode !== bundle.billingMode

  const onSave = () => {
    if (!bundle.isModifiable) return
    void run({
      channelId: bundle.channelId,
      billingTo: payer,
      billingMode: mode,
    })
  }

  return (
    <div className="space-y-4">
      <ChannelPicker channels={channels} currentChannelId={bundle.channelId} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CreditCard className="h-5 w-5" />
            {t("title")}
          </CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {!bundle.isModifiable ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                {bundle.isStandalone ? t("lockedStandalone") : null}
                {t("readOnlyNotice")}
              </AlertDescription>
            </Alert>
          ) : null}

          {/* Step 1: Who pays? */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold">{t("payer.title")}</h3>
              <p className="text-sm text-muted-foreground">
                {t("payer.description")}
              </p>
            </div>
            <RadioGroup
              value={payer}
              onValueChange={(v) => setPayer(v as PayerOption)}
              disabled={!bundle.isModifiable || isPending}
              className="grid gap-3 md:grid-cols-2"
            >
              <OptionTile
                selected={payer === "player"}
                disabled={!bundle.isModifiable}
                value="player"
                id="payer-player"
                icon={<Wallet className="h-4 w-4" />}
                title={t("payer.player.title")}
                description={t("payer.player.description")}
                badge={t("payer.player.badge")}
              />
              <OptionTile
                selected={payer === "developer"}
                disabled={!bundle.isModifiable}
                value="developer"
                id="payer-developer"
                icon={<PackageOpen className="h-4 w-4" />}
                title={t("payer.developer.title")}
                description={t("payer.developer.description")}
                badge={t("payer.developer.badge")}
              />
            </RadioGroup>
          </section>

          <Separator />

          {/* Step 2: Billing strategy */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold">{t("strategy.title")}</h3>
              <p className="text-sm text-muted-foreground">
                {t("strategy.description")}
              </p>
            </div>
            <RadioGroup
              value={mode}
              onValueChange={(v) => setMode(v as BillingMode)}
              disabled={!bundle.isModifiable || isPending}
              className="grid gap-3"
            >
              {BILLING_MODES.map((m) => {
                const key = ({
                  on_demand: "onDemand",
                  iap: "iap",
                  free: "free",
                } as const)[m]
                const Icon = ({
                  on_demand: CreditCard,
                  iap: Coins,
                  free: Gift,
                } as const)[m]
                return (
                  <OptionTile
                    key={m}
                    selected={mode === m}
                    disabled={!bundle.isModifiable}
                    value={m}
                    id={`mode-${m}`}
                    icon={<Icon className="h-4 w-4" />}
                    title={t(`strategy.${key}.title`)}
                    description={t(`strategy.${key}.description`)}
                  />
                )
              })}
            </RadioGroup>
          </section>

          <Separator />

          {/* Step 3: Progressive guidance */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">{t("next.title")}</h3>
            <p className="text-sm text-muted-foreground">
              {t(`next.${mode}.description` as `next.on_demand.description`)}
            </p>
            <div className="grid gap-2 md:grid-cols-2">
              {mode === "iap" ? (
                <>
                  <NextCard
                    href={`/monetize/iap?channel=${bundle.channelId}`}
                    title={t("next.link.iap")}
                  />
                  <NextCard
                    href={`/monetize/currency?channel=${bundle.channelId}`}
                    title={t("next.link.currency")}
                  />
                </>
              ) : null}
              {mode === "on_demand" ? (
                <>
                  <NextCard
                    href={`/monetize/iap?channel=${bundle.channelId}`}
                    title={t("next.link.iap")}
                  />
                  <NextCard
                    href={`/monetize/gifts?channel=${bundle.channelId}`}
                    title={t("next.link.gifts")}
                  />
                </>
              ) : null}
              {mode === "free" ? (
                <>
                  <NextCard
                    href={`/wallet`}
                    title={t("next.link.wallet")}
                  />
                  <NextCard
                    href={`/monetize/gifts?channel=${bundle.channelId}`}
                    title={t("next.link.gifts")}
                  />
                </>
              ) : null}
            </div>
          </section>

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

function OptionTile({
  selected,
  disabled,
  value,
  id,
  icon,
  title,
  description,
  badge,
}: {
  selected: boolean
  disabled: boolean
  value: string
  id: string
  icon: React.ReactNode
  title: string
  description: string
  badge?: string
}) {
  return (
    <div
      className={[
        "flex items-start gap-3 rounded-md border p-3 transition-colors",
        selected ? "border-primary bg-primary/5" : "border-border",
        disabled ? "opacity-60" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <RadioGroupItem value={value} id={id} disabled={disabled} />
      <Label
        htmlFor={id}
        className={["flex-1", disabled ? "cursor-not-allowed" : "cursor-pointer"].join(" ")}
      >
        <div className="flex items-center gap-2 text-sm font-medium">
          {icon}
          <span>{title}</span>
          {badge ? (
            <Badge variant="outline" className="text-[10px]">
              {badge}
            </Badge>
          ) : null}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </Label>
    </div>
  )
}

function NextCard({ href, title }: { href: string; title: string }) {
  return (
    <Link
      href={href}
      className="rounded-md border p-3 text-sm font-medium transition-colors hover:border-primary hover:bg-primary/5"
    >
      {title}
    </Link>
  )
}
