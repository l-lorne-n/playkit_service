"use client"

import { useState } from "react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@playkit/ui/card"
import { Badge } from "@playkit/ui/badge"
import { Button } from "@playkit/ui/button"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@playkit/ui/avatar"
import {
  Wallet,
  Gamepad2,
  History,
  Gift,
  CreditCard,
  TrendingUp,
  TrendingDown,
} from "lucide-react"
import { RechargeDialog } from "@/components/player/recharge-dialog"

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface PlayerGame {
  gameId: string
  gameName: string
  nickname: string
  lastPlayed: string
}

interface PlayerTransaction {
  id: string
  type: string
  amountUsd: number
  description: string | null
  createdAt: string
}

type PlayerWelcomeProps = {
  user: {
    fullName: string | null
    email: string | null
    imageUrl: string | null
  }
  balance: number
  dailyGiftAvailable: boolean
  games: PlayerGame[]
  transactions: PlayerTransaction[]
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatBalance(amount: number): string {
  const abs = Math.abs(amount)
  if (abs >= 1) return `$${abs.toFixed(2)}`
  if (abs >= 0.01) return `$${abs.toFixed(4)}`
  if (abs === 0) return "$0.00"
  return `$${abs.toFixed(6)}`
}

function formatRelativeDate(iso: string): string {
  if (!iso) return ""
  const date = new Date(iso)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffDays = Math.floor(diffMs / 86_400_000)
  if (diffDays === 0) return "Today"
  if (diffDays === 1) return "Yesterday"
  if (diffDays < 30) return `${diffDays}d ago`
  return date.toLocaleDateString()
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function PlayerWelcome({
  user,
  balance,
  dailyGiftAvailable,
  games,
  transactions,
}: PlayerWelcomeProps) {
  const t = useTranslations("dashboard.playerWelcome")
  const [rechargeOpen, setRechargeOpen] = useState(false)

  const initials = (user.fullName || user.email || "?")
    .split(" ")
    .map((part) => part.charAt(0))
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase()

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Welcome greeting */}
      <div className="flex items-center gap-4">
        <Avatar className="h-14 w-14">
          {user.imageUrl ? (
            <AvatarImage asChild src={user.imageUrl} alt={user.fullName ?? ""}>
              <Image
                src={user.imageUrl}
                alt={user.fullName ?? ""}
                width={56}
                height={56}
              />
            </AvatarImage>
          ) : null}
          <AvatarFallback>{initials || "?"}</AvatarFallback>
        </Avatar>
        <div>
          <h1 className="text-2xl font-semibold">
            {t("greeting", { name: user.fullName ?? t("fallbackName") })}
          </h1>
          <div className="flex items-center gap-2 mt-1">
            <Badge variant="secondary" className="font-medium">
              {t("roleLabel")}
            </Badge>
            {user.email ? (
              <span className="text-sm text-muted-foreground">
                {user.email}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Wallet card */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="h-4 w-4" aria-hidden />
            {t("wallet.title")}
          </CardTitle>
          <Button size="sm" onClick={() => setRechargeOpen(true)}>
            <CreditCard className="mr-2 h-4 w-4" aria-hidden />
            {t("wallet.recharge")}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <p className="text-sm text-muted-foreground">{t("wallet.balance")}</p>
            <p className="text-3xl font-bold tabular-nums">
              {formatBalance(balance)}
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Gift className="h-4 w-4 text-muted-foreground" aria-hidden />
            <span className={dailyGiftAvailable ? "text-green-600 font-medium" : "text-muted-foreground"}>
              {dailyGiftAvailable ? t("wallet.dailyGift") : t("wallet.noDailyGift")}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* My Games */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Gamepad2 className="h-4 w-4" aria-hidden />
            {t("games.title")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {games.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              {t("games.empty")}
            </p>
          ) : (
            <ul className="divide-y">
              {games.map((game) => (
                <li
                  key={game.gameId}
                  className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium">{game.gameName}</p>
                    <p className="text-xs text-muted-foreground">
                      {t("games.nickname")}: {game.nickname}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    {t("games.lastPlayed")}: {formatRelativeDate(game.lastPlayed)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Recent Transactions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4" aria-hidden />
            {t("transactions.title")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {transactions.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              {t("transactions.empty")}
            </p>
          ) : (
            <ul className="divide-y">
              {transactions.map((tx) => {
                const isPositive = tx.amountUsd >= 0
                return (
                  <li
                    key={tx.id}
                    className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-2">
                      {isPositive ? (
                        <TrendingUp className="h-4 w-4 text-green-500 shrink-0" />
                      ) : (
                        <TrendingDown className="h-4 w-4 text-red-500 shrink-0" />
                      )}
                      <div className="space-y-0.5">
                        <p className="text-sm">{tx.description || tx.type}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatRelativeDate(tx.createdAt)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-sm font-medium tabular-nums ${
                        isPositive ? "text-green-600" : "text-red-600"
                      }`}
                    >
                      {isPositive ? "+" : ""}
                      {formatBalance(tx.amountUsd)}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Recharge dialog */}
      <RechargeDialog
        open={rechargeOpen}
        onOpenChange={setRechargeOpen}
        defaultAmount={5}
      />
    </div>
  )
}
