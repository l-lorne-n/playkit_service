"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { CreditCard, Gift, PlusCircle, TrendingDown, Wallet } from "lucide-react"
import { USD_TO_CNY_DISPLAY_RATE } from "@/lib/currency-display"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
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
import type {
  AvailableGift,
  ConsumptionRow,
  RechargeRow,
  WalletBundle,
} from "../_types"
import { redeemDeveloperGiftAction } from "../_actions"

type Props = {
  bundle: WalletBundle
}

export function WalletPageClient({ bundle }: Props) {
  const t = useTranslations("dashboard.wallet")
  return (
    <div className="space-y-4">
      <BalanceCard bundle={bundle} t={t} />
      <GiftsCard gifts={bundle.availableGifts} t={t} />
      <HistoryTabs bundle={bundle} t={t} />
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
    <Card>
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
              ${summary.balanceUsd.toFixed(2)}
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
              ${summary.maxOverdraftUsd.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">
              {t("balance.dailyAvg")}
            </div>
            <div className="text-sm tabular-nums">
              ${dailyAvgUsd.toFixed(2)}/d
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

function GiftsCard({
  gifts,
  t,
}: {
  gifts: AvailableGift[]
  t: ReturnType<typeof useTranslations>
}) {
  const [target, setTarget] = React.useState<AvailableGift | null>(null)
  if (gifts.length === 0) return null
  return (
    <Card>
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
                  +${g.amount.toFixed(2)}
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
          successToast={t("gifts.success")}
          action={() => redeemDeveloperGiftAction({ giftName: target.name })}
        />
      ) : null}
    </Card>
  )
}

function HistoryTabs({
  bundle,
  t,
}: {
  bundle: WalletBundle
  t: ReturnType<typeof useTranslations>
}) {
  const rechargeColumns: DataTableColumn<RechargeRow>[] = [
    {
      key: "amount",
      header: t("recharges.col.amount"),
      align: "right",
      width: "120px",
      cell: (row: RechargeRow) => (
        <span className="font-medium tabular-nums text-green-600">
          +${row.amountUsd.toFixed(2)}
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
          -${Math.abs(row.amountUsd).toFixed(2)}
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
    <Tabs defaultValue="recharges">
      <TabsList>
        <TabsTrigger value="recharges">{t("recharges.tab")}</TabsTrigger>
        <TabsTrigger value="consumptions">{t("consumptions.tab")}</TabsTrigger>
      </TabsList>
      <TabsContent value="recharges">
        <Card>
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
        <Card>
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
