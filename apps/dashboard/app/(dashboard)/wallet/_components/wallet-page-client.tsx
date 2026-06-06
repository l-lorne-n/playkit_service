"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  CheckCircle2,
  CreditCard,
  Gift,
  Layers,
  PlusCircle,
  Ticket,
  TrendingDown,
  Wallet,
} from "lucide-react"
import {
  formatTransactionAmount,
  formatUsdAmount,
  USD_TO_CNY_DISPLAY_RATE,
} from "@/lib/currency-display"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@playkit/ui"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
} from "@playkit/console/components"
import { formatDbTimestamp } from "@/lib/date-utils"
import { RechargeDialog } from "@/components/player/recharge-dialog"
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "@/components/dashboard-shell/command-palette"
import { useScrollToHash } from "@/components/dashboard-shell/use-scroll-to-hash"
import type {
  AvailableGift,
  ConsumptionRow,
  RechargeRow,
  WalletBundle,
  WalletSpendByModel,
} from "../_types"
import { redeemDeveloperGiftAction, redeemGiftCodeAction } from "../_actions"

type Props = {
  bundle: WalletBundle
}

export function WalletPageClient({ bundle }: Props) {
  const t = useTranslations("dashboard.wallet")
  const tShell = useTranslations("dashboard.shell.sidebar")
  const router = useRouter()
  const [historyTab, setHistoryTab] = React.useState<"recharges" | "consumptions">(
    "recharges",
  )

  // Sync the active history tab with `#recharge` / `#consumption` hash so cmdk
  // deep links actually switch the tab (Radix unmounts inactive TabsContent).
  React.useEffect(() => {
    if (typeof window === "undefined") return
    function syncFromHash() {
      const hash = decodeURIComponent(window.location.hash.slice(1))
      if (hash === "recharge") setHistoryTab("recharges")
      else if (hash === "consumption") setHistoryTab("consumptions")
    }
    syncFromHash()
    window.addEventListener("hashchange", syncFromHash)
    return () => window.removeEventListener("hashchange", syncFromHash)
  }, [])

  useScrollToHash([historyTab])

  // palette registration: surface Wallet sub-sections in Cmd+K
  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    const group = tShell("account.wallet")
    const parentPath = [tShell("group.account"), tShell("account.wallet")]
    const mk = (
      slug: string,
      label: string,
      keywords: string[],
    ): PaletteItem => ({
      id: `nav:/wallet#${slug}`,
      label,
      group,
      parentPath,
      kind: "navigate",
      keywords,
      onSelect: () => router.push(`/wallet#${slug}`),
    })
    return [
      mk("balance", "Balance", ["balance", "wallet", "余额", "钱包"]),
      mk("spend-overview", "Spend overview", [
        "spend",
        "model",
        "breakdown",
        "消费",
        "明细",
      ]),
      mk("gift-code", "Redeem a code", [
        "gift code",
        "redeem",
        "兑换码",
        "兑换",
      ]),
      mk("gifts", "Gifts", ["gifts", "gift", "礼物", "赠送"]),
      mk("recharge", "Recharge history", [
        "recharge",
        "top up",
        "充值",
      ]),
      mk("consumption", "Consumption history", [
        "consumption",
        "history",
        "消费",
        "历史",
      ]),
    ]
  }, [router, tShell])

  useCommandPaletteExtras("account-wallet", paletteItems)

  return (
    <div className="space-y-4">
      <BalanceCard bundle={bundle} t={t} />
      <SpendOverviewCard bundle={bundle} t={t} />
      <GiftCodeCard t={t} />
      <GiftsCard gifts={bundle.availableGifts} t={t} />
      <HistoryTabs
        bundle={bundle}
        t={t}
        value={historyTab}
        onValueChange={setHistoryTab}
      />
    </div>
  )
}

function BalanceCard({
  bundle,
  t,
}: {
  bundle: WalletBundle
  t: ReturnType<typeof useTranslations>
}) {
  const { summary, dailyAvgUsd, estimatedDaysLeft } = bundle
  const cnyDisplay = summary.balanceUsd * USD_TO_CNY_DISPLAY_RATE
  const [rechargeOpen, setRechargeOpen] = React.useState(false)

  return (
    <Card id="balance">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wallet className="h-4 w-4" />
              {t("balance.title")}
            </CardTitle>
            <CardDescription>{t("balance.desc")}</CardDescription>
          </div>
          <Badge variant={summary.isActive ? "secondary" : "destructive"}>
            {summary.isActive ? t("balance.active") : t("balance.paused")}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-6">
          <div>
            <div className="text-xs text-muted-foreground">
              {t("balance.available")}
            </div>
            <div className="text-3xl font-semibold tabular-nums">
              {formatUsdAmount(summary.balanceUsd)}
            </div>
            <div className="text-xs tabular-nums text-muted-foreground">
              ≈ ¥{cnyDisplay.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">
              {t("balance.overdraft")}
            </div>
            <div className="text-sm tabular-nums">
              {formatUsdAmount(summary.maxOverdraftUsd)}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">
              {t("balance.dailyAvg")}
            </div>
            <div className="text-sm tabular-nums">
              {formatUsdAmount(dailyAvgUsd)}/d
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">
              {t("balance.estimatedDays")}
            </div>
            <div className="text-sm tabular-nums">
              {estimatedDaysLeft === null ? "—" : `${estimatedDaysLeft} ${t("balance.days")}`}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-2 border-t pt-3 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {t("balance.totalRecharged")}
            </span>
            <span className="font-medium tabular-nums text-green-600">
              {formatUsdAmount(summary.totalRechargedUsd)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {t("balance.totalConsumed")}
            </span>
            <span className="font-medium tabular-nums text-red-500">
              {formatUsdAmount(summary.totalConsumedUsd)}
            </span>
          </div>
        </div>
        <Button onClick={() => setRechargeOpen(true)}>
          <CreditCard className="mr-1 h-4 w-4" />
          {t("balance.rechargeCta")}
        </Button>
      </CardContent>
      <RechargeDialog
        open={rechargeOpen}
        onOpenChange={setRechargeOpen}
        defaultAmount={20}
      />
    </Card>
  )
}

function SpendOverviewCard({
  bundle,
  t,
}: {
  bundle: WalletBundle
  t: ReturnType<typeof useTranslations>
}) {
  const { spendByModel, spend30dUsd } = bundle
  const spendColumns: DataTableColumn<WalletSpendByModel>[] = [
    {
      key: "model",
      header: t("spendOverview.col.model"),
      cell: (row: WalletSpendByModel) => (
        <span className="font-medium">{row.modelName}</span>
      ),
    },
    {
      key: "requests",
      header: t("spendOverview.col.requests"),
      align: "right",
      width: "100px",
      cell: (row: WalletSpendByModel) => row.requests.toLocaleString(),
    },
    {
      key: "cost",
      header: t("spendOverview.col.cost"),
      align: "right",
      width: "120px",
      cell: (row: WalletSpendByModel) => (
        <span className="font-mono text-red-500">
          {formatUsdAmount(row.costUsd)}
        </span>
      ),
    },
  ]

  return (
    <Card id="spend-overview">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="h-4 w-4" />
              {t("spendOverview.title")}
            </CardTitle>
            <CardDescription>{t("spendOverview.desc")}</CardDescription>
          </div>
          <div className="text-right">
            <div className="text-xs text-muted-foreground">
              {t("spendOverview.total30d")}
            </div>
            <div className="text-lg font-semibold tabular-nums text-red-500">
              {formatUsdAmount(spend30dUsd)}
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <DataTable
          columns={spendColumns}
          rows={spendByModel}
          rowKey={(r: WalletSpendByModel) => r.modelName}
          emptyTitle={t("spendOverview.empty")}
        />
      </CardContent>
    </Card>
  )
}

function GiftCodeCard({
  t,
}: {
  t: ReturnType<typeof useTranslations>
}) {
  const router = useRouter()
  const [code, setCode] = React.useState("")
  const [confirmOpen, setConfirmOpen] = React.useState(false)
  // 兑换成功后展示的到账金额；非 null 即打开成功弹窗。
  const [successAmount, setSuccessAmount] = React.useState<number | null>(null)

  const trimmed = code.trim()

  return (
    <Card id="gift-code">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Ticket className="h-4 w-4" />
          {t("giftCode.title")}
        </CardTitle>
        <CardDescription>{t("giftCode.desc")}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && trimmed) setConfirmOpen(true)
            }}
            placeholder={t("giftCode.placeholder")}
            className="font-mono uppercase sm:max-w-xs"
          />
          <Button onClick={() => setConfirmOpen(true)} disabled={!trimmed}>
            <Ticket className="mr-1 h-4 w-4" />
            {t("giftCode.cta")}
          </Button>
        </div>
      </CardContent>

      {/* 点击兑换后先确认 */}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t("giftCode.confirm.title")}
        description={t("giftCode.confirm.desc", { code: trimmed })}
        confirmLabel={t("giftCode.cta")}
        action={() => redeemGiftCodeAction({ code: trimmed })}
        onSuccess={(data) => {
          setCode("")
          setSuccessAmount(data.amountUsd)
          router.refresh()
        }}
      />

      {/* 兑换成功后的结果弹窗（非静默） */}
      <Dialog
        open={successAmount !== null}
        onOpenChange={(o) => !o && setSuccessAmount(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              {t("giftCode.success")}
            </DialogTitle>
            <DialogDescription>
              {t("giftCode.successDesc", {
                amount: formatUsdAmount(successAmount ?? 0),
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setSuccessAmount(null)}>
              {t("giftCode.done")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

function GiftsCard({
  gifts,
  t,
}: {
  gifts: AvailableGift[]
  t: ReturnType<typeof useTranslations>
}) {
  const router = useRouter()
  const [target, setTarget] = React.useState<AvailableGift | null>(null)
  // 领取成功后展示的礼包名；非 null 即打开成功弹窗。
  const [successName, setSuccessName] = React.useState<string | null>(null)
  if (gifts.length === 0) return null
  return (
    <Card id="gifts">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Gift className="h-4 w-4" />
          {t("gifts.title")}
        </CardTitle>
        <CardDescription>{t("gifts.desc")}</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {gifts.map((g) => (
          <div
            key={g.id}
            className="flex items-center justify-between rounded-md border p-3"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">
                {g.displayName}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {g.description || t(`gifts.kind.${g.kind}`)}
              </div>
              {g.kind === "balance" || g.kind === "credits" ? (
                <div className="mt-1 text-sm font-semibold tabular-nums">
                  {formatTransactionAmount(g.amount)}
                </div>
              ) : null}
            </div>
            <Button size="sm" onClick={() => setTarget(g)}>
              <PlusCircle className="mr-1 h-3.5 w-3.5" />
              {t("gifts.claim")}
            </Button>
          </div>
        ))}
      </CardContent>
      {target ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setTarget(null)}
          title={t("gifts.confirm.title")}
          description={t("gifts.confirm.desc", { name: target.displayName })}
          confirmLabel={t("gifts.claim")}
          action={() => redeemDeveloperGiftAction({ giftName: target.name })}
          onSuccess={(data) => {
            setSuccessName(data.giftName)
            router.refresh()
          }}
        />
      ) : null}

      {/* 领取成功后的结果弹窗（非静默） */}
      <Dialog
        open={successName !== null}
        onOpenChange={(o) => !o && setSuccessName(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              {t("gifts.success")}
            </DialogTitle>
            <DialogDescription>
              {t("gifts.successDesc", { name: successName ?? "" })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setSuccessName(null)}>
              {t("giftCode.done")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

function HistoryTabs({
  bundle,
  t,
  value,
  onValueChange,
}: {
  bundle: WalletBundle
  t: ReturnType<typeof useTranslations>
  value: "recharges" | "consumptions"
  onValueChange: (v: "recharges" | "consumptions") => void
}) {
  const rechargeColumns: DataTableColumn<RechargeRow>[] = [
    {
      key: "amount",
      header: t("recharges.col.amount"),
      align: "right",
      width: "120px",
      cell: (row: RechargeRow) => (
        <span className="font-medium tabular-nums text-green-600">
          {formatTransactionAmount(row.amountUsd)}
        </span>
      ),
    },
    {
      key: "method",
      header: t("recharges.col.method"),
      width: "120px",
      cell: (row: RechargeRow) => (
        <Badge variant="outline" className="uppercase">
          {row.paymentMethod}
        </Badge>
      ),
    },
    {
      key: "desc",
      header: t("recharges.col.desc"),
      cell: (row: RechargeRow) => (
        <span className="text-sm text-muted-foreground">
          {row.description ?? "—"}
        </span>
      ),
    },
    {
      key: "at",
      header: t("recharges.col.at"),
      width: "160px",
      cell: (row: RechargeRow) => (
        <span className="text-xs text-muted-foreground">
          {formatDbTimestamp(row.createdAt)}
        </span>
      ),
    },
  ]

  const consumptionColumns: DataTableColumn<ConsumptionRow>[] = [
    {
      key: "amount",
      header: t("consumptions.col.amount"),
      align: "right",
      width: "120px",
      cell: (row: ConsumptionRow) => (
        <span className="font-medium tabular-nums text-red-600">
          {formatTransactionAmount(-Math.abs(row.amountUsd))}
        </span>
      ),
    },
    {
      key: "model",
      header: t("consumptions.col.model"),
      cell: (row: ConsumptionRow) => (
        <span className="text-sm">{row.modelName ?? "—"}</span>
      ),
    },
    {
      key: "desc",
      header: t("consumptions.col.desc"),
      cell: (row: ConsumptionRow) => (
        <span className="text-sm text-muted-foreground">
          {row.description ?? "—"}
        </span>
      ),
    },
    {
      key: "at",
      header: t("consumptions.col.at"),
      width: "160px",
      cell: (row: ConsumptionRow) => (
        <span className="text-xs text-muted-foreground">
          {formatDbTimestamp(row.createdAt)}
        </span>
      ),
    },
  ]
  return (
    <Tabs
      value={value}
      onValueChange={(v) => onValueChange(v as "recharges" | "consumptions")}
    >
      <TabsList>
        <TabsTrigger value="recharges">{t("recharges.tab")}</TabsTrigger>
        <TabsTrigger value="consumptions">{t("consumptions.tab")}</TabsTrigger>
      </TabsList>
      <TabsContent value="recharges">
        <Card id="recharge">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{t("recharges.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            <DataTable
              columns={rechargeColumns}
              rows={bundle.recharges}
              rowKey={(r) => r.id}
              emptyTitle={t("recharges.empty")}
            />
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="consumptions">
        <Card id="consumption">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingDown className="h-4 w-4" />
              {t("consumptions.title")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <DataTable
              columns={consumptionColumns}
              rows={bundle.consumptions}
              rowKey={(r) => r.id}
              emptyTitle={t("consumptions.empty")}
            />
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  )
}
