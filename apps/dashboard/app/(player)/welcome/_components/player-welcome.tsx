"use client"

import Link from "next/link"
import Image from "next/image"
import { useFormatter, useTranslations } from "next-intl"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@playkit/ui/card"
import { Button } from "@playkit/ui/button"
import { Badge } from "@playkit/ui/badge"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@playkit/ui/avatar"
import {
  ArrowRight,
  Clock,
  Gamepad2,
  Gift,
  Sparkles,
  Wallet,
  XCircle,
} from "lucide-react"
import type { OnboardingSnapshot } from "@/app/onboarding/_types"

const PLAYER_PERKS = [
  { key: "play", icon: Gamepad2 },
  { key: "wallet", icon: Wallet },
  { key: "gifts", icon: Gift },
] as const

type PlayerWelcomeProps = {
  user: {
    fullName: string | null
    email: string | null
    imageUrl: string | null
  }
  snapshot: OnboardingSnapshot
}

export function PlayerWelcome({ user, snapshot }: PlayerWelcomeProps) {
  const t = useTranslations("dashboard.playerWelcome")
  const format = useFormatter()

  const initials = (user.fullName || user.email || "?")
    .split(" ")
    .map((part) => part.charAt(0))
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase()

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <Avatar className="h-16 w-16">
            {user.imageUrl ? (
              <AvatarImage asChild src={user.imageUrl} alt={user.fullName ?? ""}>
                <Image
                  src={user.imageUrl}
                  alt={user.fullName ?? ""}
                  width={64}
                  height={64}
                />
              </AvatarImage>
            ) : null}
            <AvatarFallback>{initials || "?"}</AvatarFallback>
          </Avatar>
          <div className="flex-1 space-y-1">
            <CardTitle className="text-2xl">
              {t("greeting", { name: user.fullName ?? t("fallbackName") })}
            </CardTitle>
            <CardDescription className="flex flex-col items-center gap-2 sm:flex-row sm:items-center">
              <Badge variant="secondary" className="font-medium">
                {t("roleLabel")}
              </Badge>
              {user.email ? (
                <span className="text-sm text-muted-foreground">
                  {user.email}
                </span>
              ) : null}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{t("roleExplain")}</p>
          <ul className="grid gap-3 sm:grid-cols-3">
            {PLAYER_PERKS.map(({ key, icon: Icon }) => (
              <li
                key={key}
                className="flex flex-col gap-2 rounded-lg border bg-card p-4"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted">
                  <Icon className="h-4 w-4" aria-hidden />
                </div>
                <div className="space-y-1 text-sm">
                  <div className="font-medium">{t(`perks.${key}.title`)}</div>
                  <div className="text-muted-foreground">
                    {t(`perks.${key}.description`)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {snapshot.status === "pending" ? (
        <Card>
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <Clock className="h-5 w-5" aria-hidden />
            </div>
            <div className="flex-1 space-y-1">
              <CardTitle className="text-lg">
                {t("pending.title")}
              </CardTitle>
              <CardDescription>
                {snapshot.submittedAt
                  ? t("pending.descriptionWithTime", {
                      when: format.dateTime(new Date(snapshot.submittedAt), {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      }),
                    })
                  : t("pending.description")}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/onboarding">
                {t("pending.viewStatus")}
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : snapshot.status === "rejected" ? (
        <Card>
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-red-600">
              <XCircle className="h-5 w-5" aria-hidden />
            </div>
            <div className="flex-1 space-y-1">
              <CardTitle className="text-lg">{t("rejected.title")}</CardTitle>
              <CardDescription>{t("rejected.description")}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {snapshot.rejectionReason ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                {snapshot.rejectionReason}
              </div>
            ) : null}
            <Button asChild>
              <Link href="/onboarding">
                {t("rejected.cta")}
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-blue-200 bg-blue-50/40">
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-blue-600">
              <Sparkles className="h-5 w-5" aria-hidden />
            </div>
            <div className="flex-1 space-y-1">
              <CardTitle className="text-lg">{t("upgrade.title")}</CardTitle>
              <CardDescription>{t("upgrade.description")}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <Button asChild size="lg">
              <Link href="/onboarding">
                {t("upgrade.cta")}
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
