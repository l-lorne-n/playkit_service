"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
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
  Switch,
} from "@playkit/ui"
import {
  AlertTriangle,
  Coins,
  CreditCard,
  PackageOpen,
  Wallet,
} from "lucide-react"
import { useAction } from "@playkit/console/hooks"
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "@/components/dashboard-shell/command-palette"
import { useScrollToHash } from "@/components/dashboard-shell/use-scroll-to-hash"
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

const BILLING_MODES: BillingMode[] = ["on_demand", "iap"]

export function ModePageClient({ bundle, channels }: Props) {
  const t = useTranslations("dashboard.monetize.mode")
  const tShell = useTranslations("dashboard.shell.sidebar")
  const router = useRouter()
  const [payer, setPayer] = React.useState<PayerOption>(bundle.billingTo)
  const [mode, setMode] = React.useState<BillingMode>(bundle.billingMode)
  const [blockPlayerAi, setBlockPlayerAi] = React.useState(bundle.blockPlayerAiAccess)

  useScrollToHash()

  // palette registration: surface Mode sub-sections in Cmd+K
  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    const group = tShell("monetize.mode")
    const parentPath = [tShell("group.monetize"), tShell("monetize.mode")]
    const mk = (
      slug: string,
      label: string,
      keywords: string[],
    ): PaletteItem => ({
      id: `nav:/monetize/mode#${slug}`,
      label,
      group,
      parentPath,
      kind: "navigate",
      keywords,
      onSelect: () => router.push(`/monetize/mode#${slug}`),
    })
    return [
      mk("payer", "Payer", [
        "payer",
        "developer",
        "player",
        "付费方",
        "开发者",
        "玩家",
      ]),
      mk("billing-mode", "Billing mode", [
        "billing",
        "mode",
        "strategy",
        "账单",
        "计费模式",
      ]),
      mk("block-ai", "Block player AI access", [
        "block",
        "ai access",
        "禁用",
        "ai访问",
      ]),
    ]
  }, [router, tShell])
  useCommandPaletteExtras("monetize-mode", paletteItems)

  React.useEffect(() => {
    setPayer(bundle.billingTo)
    setMode(bundle.billingMode)
    setBlockPlayerAi(bundle.blockPlayerAiAccess)
  }, [bundle.billingTo, bundle.billingMode, bundle.blockPlayerAiAccess, bundle.channelId])

  // Auto-set side effects when payer changes
  React.useEffect(() => {
    if (payer === "developer") {
      setMode("on_demand")
    } else {
      setBlockPlayerAi(false)
    }
  }, [payer])

  const { run, isPending } = useAction(setBillingModeAction, {
    successToast: t("saveSuccess"),
    errorToast: true,
  })

  const hasChanges =
    payer !== bundle.billingTo ||
    mode !== bundle.billingMode ||
    blockPlayerAi !== bundle.blockPlayerAiAccess

  const onSave = () => {
    if (!bundle.isModifiable) return
    void run({
      channelId: bundle.channelId,
      billingTo: payer,
      billingMode: mode,
      blockPlayerAiAccess: blockPlayerAi,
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
          <section id="payer" className="space-y-3">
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

          {/* Step 2: Billing strategy (only when player pays) */}
          {payer === "player" ? (
            <section id="billing-mode" className="space-y-3">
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
                  const keyMap: Record<string, string> = {
                    on_demand: "onDemand",
                    iap: "iap",
                  }
                  const iconMap: Record<string, typeof CreditCard> = {
                    on_demand: CreditCard,
                    iap: Coins,
                  }
                  const key = keyMap[m] ?? m
                  const Icon = iconMap[m] ?? CreditCard
                  return (
                    <OptionTile
                      key={m}
                      selected={mode === m}
                      disabled={!bundle.isModifiable}
                      value={m}
                      id={`mode-${m}`}
                      icon={<Icon className="h-4 w-4" />}
                      title={t(`strategy.${key}.title` as `strategy.onDemand.title`)}
                      description={t(`strategy.${key}.description` as `strategy.onDemand.description`)}
                    />
                  )
                })}
              </RadioGroup>
            </section>
          ) : null}

          <Separator />

          {/* Developer-only AI access */}
          <section id="block-ai" className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold">{t("devOnly.title")}</h3>
              <p className="text-sm text-muted-foreground">{t("devOnly.description")}</p>
            </div>
            {payer === "developer" ? (
              <div className="flex items-center gap-3">
                <Switch
                  id="dev-only-ai"
                  checked={blockPlayerAi}
                  onCheckedChange={setBlockPlayerAi}
                  disabled={!bundle.isModifiable || isPending}
                />
                <Label htmlFor="dev-only-ai" className="text-sm">
                  {t("devOnly.toggleLabel")}
                </Label>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground italic">
                {t("devOnly.autoDisabled")}
              </p>
            )}
          </section>

          <Separator />

          {/* Next steps guidance */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">{t("next.title")}</h3>
            {payer === "player" ? (
              <>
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
                        href={`/monetize/incentives?channel=${bundle.channelId}`}
                        title={t("next.link.gifts")}
                      />
                    </>
                  ) : null}
                </div>
              </>
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                <NextCard
                  href={`/wallet`}
                  title={t("next.link.wallet")}
                />
                <NextCard
                  href={`/monetize/incentives?channel=${bundle.channelId}`}
                  title={t("next.link.gifts")}
                />
              </div>
            )}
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
