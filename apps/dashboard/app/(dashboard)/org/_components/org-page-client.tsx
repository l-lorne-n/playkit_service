"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@playkit/ui/avatar"
import { Badge } from "@playkit/ui/badge"
import { Separator } from "@playkit/ui/separator"
import { Building2, User, Gamepad2, Wallet, Users, Calendar } from "lucide-react"
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "@/components/dashboard-shell/command-palette"
import { useScrollToHash } from "@/components/dashboard-shell/use-scroll-to-hash"

type OrgProps = {
  kind: "organization"
  orgName: string
  orgSlug: string | null
  orgImageUrl: string
  orgCreatedAt: number
  memberCount: number
  gamesCount: number
  balanceUsd: number | null
}

type PersonalProps = {
  kind: "personal"
  userName: string
  userImageUrl: string | null
  userEmail: string | null
  gamesCount: number
  balanceUsd: number | null
}

type Props = OrgProps | PersonalProps

function formatBalance(usd: number | null): string {
  if (usd === null) return "-"
  if (usd >= 1) return `$${usd.toFixed(2)}`
  if (usd >= 0.01) return `$${usd.toFixed(4)}`
  if (usd === 0) return "$0.00"
  return `$${usd.toFixed(6)}`
}

function StatItem({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string | number
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-lg font-semibold">{value}</p>
      </div>
    </div>
  )
}

export function OrgPageClient(props: Props) {
  const tShell = useTranslations("dashboard.shell.sidebar")
  const router = useRouter()

  useScrollToHash()

  // palette registration: surface Org sub-sections in Cmd+K
  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    const group = tShell("account.org")
    const parentPath = [tShell("group.account"), tShell("account.org")]
    const mk = (
      slug: string,
      label: string,
      keywords: string[],
    ): PaletteItem => ({
      id: `nav:/org#${slug}`,
      label,
      group,
      parentPath,
      kind: "navigate",
      keywords,
      onSelect: () => router.push(`/org#${slug}`),
    })
    return [
      mk("profile", "Profile", [
        "profile",
        "organization",
        "workspace",
        "组织",
        "工作区",
        "资料",
      ]),
      mk("stats", "Stats", [
        "stats",
        "members",
        "games",
        "balance",
        "成员",
        "游戏",
        "余额",
        "统计",
      ]),
    ]
  }, [router, tShell])

  useCommandPaletteExtras("account-org", paletteItems)

  if (props.kind === "organization") {
    const createdDate = new Date(props.orgCreatedAt).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    })

    return (
      <div className="space-y-4">
        <Card id="profile">
          <CardHeader>
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16">
                <AvatarImage src={props.orgImageUrl} alt={props.orgName} />
                <AvatarFallback>
                  <Building2 className="h-7 w-7" />
                </AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <CardTitle className="text-xl">{props.orgName}</CardTitle>
                {props.orgSlug && (
                  <CardDescription className="font-mono text-sm">
                    @{props.orgSlug}
                  </CardDescription>
                )}
              </div>
              <Badge variant="secondary">Organization</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <Separator className="mb-6" />
            <div
              id="stats"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
            >
              <StatItem icon={Users} label="Members" value={props.memberCount} />
              <StatItem icon={Gamepad2} label="Games" value={props.gamesCount} />
              <StatItem
                icon={Wallet}
                label="Wallet Balance"
                value={formatBalance(props.balanceUsd)}
              />
              <StatItem icon={Calendar} label="Created" value={createdDate} />
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Personal workspace
  return (
    <div className="space-y-4">
      <Card id="profile">
        <CardHeader>
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16">
              {props.userImageUrl && (
                <AvatarImage src={props.userImageUrl} alt={props.userName} />
              )}
              <AvatarFallback>
                <User className="h-7 w-7" />
              </AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <CardTitle className="text-xl">{props.userName}</CardTitle>
              {props.userEmail && (
                <CardDescription>{props.userEmail}</CardDescription>
              )}
            </div>
            <Badge variant="outline">Personal Workspace</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <Separator className="mb-6" />
          <div id="stats" className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <StatItem icon={Gamepad2} label="Games" value={props.gamesCount} />
            <StatItem
              icon={Wallet}
              label="Wallet Balance"
              value={formatBalance(props.balanceUsd)}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
