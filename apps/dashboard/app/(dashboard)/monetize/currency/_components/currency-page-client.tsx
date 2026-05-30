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
  Label,
} from "@playkit/ui"
import { ArrowRight, Coins, Info, Lock } from "lucide-react"
import { useAction } from "@playkit/console/hooks"
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "@/components/dashboard-shell/command-palette"
import { useScrollToHash } from "@/components/dashboard-shell/use-scroll-to-hash"
import { ChannelPicker } from "../../_lib/no-channel"
import type { CurrencyBundle } from "../_types"
import { setCurrencyAction } from "../_actions"

type Props = {
  bundle: CurrencyBundle
  channels: { id: string; name: string; channelType: string | null }[]
}

const PREVIEW_USDS = [1, 5, 10]

export function CurrencyPageClient({ bundle, channels }: Props) {
  const t = useTranslations("dashboard.monetize.currency")
  const tShell = useTranslations("dashboard.shell.sidebar")
  const router = useRouter()

  const [rate, setRate] = React.useState<string>(
    String(bundle.usdToDisplayRate),
  )

  useScrollToHash()

  // palette registration: surface Currency sub-sections in Cmd+K
  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    const group = tShell("monetize.currency")
    const parentPath = [tShell("group.monetize"), tShell("monetize.currency")]
    const mk = (
      slug: string,
      label: string,
      keywords: string[],
    ): PaletteItem => ({
      id: `nav:/monetize/currency#${slug}`,
      label,
      group,
      parentPath,
      kind: "navigate",
      keywords,
      onSelect: () => router.push(`/monetize/currency#${slug}`),
    })
    return [
      mk("exchange-rate", "Exchange rate", [
        "exchange rate",
        "rate",
        "汇率",
        "兑换",
      ]),
    ]
  }, [router, tShell])
  useCommandPaletteExtras("monetize-currency", paletteItems)

  React.useEffect(() => {
    setRate(String(bundle.usdToDisplayRate))
  }, [bundle])

  const { run, isPending } = useAction(setCurrencyAction, {
    successToast: t("saveSuccess"),
    errorToast: true,
  })

  const numericRate = bundle.isStandalone ? 1 : Number(rate) || 0

  const hasChanges =
    !bundle.isStandalone && numericRate !== bundle.usdToDisplayRate

  const onSave = () => {
    if (!bundle.isModifiable) return
    if (numericRate <= 0) return
    void run({
      channelId: bundle.channelId,
      usdToDisplayRate: numericRate,
    })
  }

  return (
    <div className="space-y-4">
      <ChannelPicker channels={channels} currentChannelId={bundle.channelId} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Coins className="h-5 w-5" />
            {t("title")}
          </CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {!bundle.isModifiable ? (
            <Alert>
              <Lock className="h-4 w-4" />
              <AlertDescription>{t("readOnlyNotice")}</AlertDescription>
            </Alert>
          ) : null}

          {/* Display rate */}
          <section id="exchange-rate" className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold">{t("rate.title")}</h3>
              <p className="text-sm text-muted-foreground">
                {t("rate.description")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">
                {t("rate.prefix")}
              </span>
              <Input
                type="number"
                min={1}
                step={1}
                value={bundle.isStandalone ? "1" : rate}
                disabled={bundle.isStandalone || !bundle.isModifiable || isPending}
                onChange={(e) => setRate(e.target.value)}
                className="w-32"
              />
              <span className="text-sm text-muted-foreground">
                {t("rate.suffix")}
              </span>
            </div>
            {bundle.isStandalone ? (
              <Alert>
                <Info className="h-4 w-4" />
                <AlertDescription>{t("rate.standaloneLock")}</AlertDescription>
              </Alert>
            ) : null}

            <div className="rounded-md bg-muted/50 p-3">
              <Label className="text-xs text-muted-foreground">
                {t("rate.preview")}
              </Label>
              <div className="mt-2 grid gap-1 text-sm">
                {PREVIEW_USDS.map((usd) => (
                  <div key={usd} className="flex items-center gap-2">
                    <span className="w-12 text-muted-foreground">${usd}</span>
                    <ArrowRight className="h-3 w-3 text-muted-foreground" />
                    <span className="font-medium">
                      {Math.round(usd * numericRate)} {t("rate.unit")}
                    </span>
                  </div>
                ))}
              </div>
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
