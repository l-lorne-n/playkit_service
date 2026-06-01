"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { OrganizationProfile } from "@clerk/nextjs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@playkit/ui/avatar"
import { Badge } from "@playkit/ui/badge"
import { Separator } from "@playkit/ui/separator"
import { Building2, User, Gamepad2, Wallet, Users, Calendar, LayoutDashboard } from "lucide-react"
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "@/components/dashboard-shell/command-palette"
import { formatUsdAmount } from "@/lib/currency-display"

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
  return formatUsdAmount(usd)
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

/**
 * Clerk `<OrganizationProfile />` styled to sit flush inside the dashboard
 * content area (no second card chrome, full width). Keeps its own navbar so
 * General / Members / invitations / domains all work out of the box. The
 * component localizes via the `localization` prop on `<ClerkProvider>` (set in
 * `app/layout.tsx`), so no per-element copy is needed here.
 */
const ORG_PROFILE_APPEARANCE = {
  elements: {
    rootBox: "w-full",
    cardBox: "w-full max-w-none rounded-lg border border-border shadow-none",
    // The component renders its own surface; let the page background show
    // through so it matches sibling dashboard pages.
    card: "bg-card",
    navbar: "border-r border-border",
    pageScrollBox: "px-6",
  },
} as const

export function OrgPageClient(props: Props) {
  const t = useTranslations("dashboard.org")
  const router = useRouter()

  // Surface the Organization page in Cmd+K. We deep-link only to /org itself —
  // Clerk owns the internal tab routes, so we don't hardcode their segments.
  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    return [
      {
        id: "nav:/org",
        label: t("paletteOrg"),
        group: t("paletteOrg"),
        kind: "navigate",
        keywords: [
          "org",
          "organization",
          "members",
          "invite",
          "roles",
          "workspace",
          "组织",
          "成员",
          "邀请",
          "角色",
          "工作区",
        ],
        onSelect: () => router.push("/org"),
      },
    ]
  }, [router, t])

  useCommandPaletteExtras("account-org", paletteItems)

  if (props.kind === "organization") {
    const createdDate = new Date(props.orgCreatedAt).toLocaleDateString(
      undefined,
      { year: "numeric", month: "long", day: "numeric" },
    )

    return (
      <OrganizationProfile
        routing="path"
        path="/org"
        appearance={ORG_PROFILE_APPEARANCE}
      >
        {/* Custom landing page: keep the existing at-a-glance stats. */}
        <OrganizationProfile.Page
          label={t("overview")}
          url="overview"
          labelIcon={<LayoutDashboard className="h-4 w-4" />}
        >
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16">
                <AvatarImage src={props.orgImageUrl} alt={props.orgName} />
                <AvatarFallback>
                  <Building2 className="h-7 w-7" />
                </AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <h2 className="text-xl font-semibold">{props.orgName}</h2>
                {props.orgSlug && (
                  <p className="font-mono text-sm text-muted-foreground">
                    @{props.orgSlug}
                  </p>
                )}
              </div>
              <Badge variant="secondary">{t("orgBadge")}</Badge>
            </div>
            <Separator />
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <StatItem icon={Users} label={t("members")} value={props.memberCount} />
              <StatItem icon={Gamepad2} label={t("games")} value={props.gamesCount} />
              <StatItem
                icon={Wallet}
                label={t("balance")}
                value={formatBalance(props.balanceUsd)}
              />
              <StatItem icon={Calendar} label={t("created")} value={createdDate} />
            </div>
          </div>
        </OrganizationProfile.Page>

        {/* Reorder Clerk's default pages to sit after the overview. */}
        <OrganizationProfile.Page label="general" />
        <OrganizationProfile.Page label="members" />
      </OrganizationProfile>
    )
  }

  // Personal workspace — there is no organization to manage. Keep the
  // read-only summary and point the user at creating an org for team features.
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
            <Badge variant="outline">{t("personalBadge")}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <Separator className="mb-6" />
          <div id="stats" className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <StatItem icon={Gamepad2} label={t("games")} value={props.gamesCount} />
            <StatItem
              icon={Wallet}
              label={t("balance")}
              value={formatBalance(props.balanceUsd)}
            />
          </div>
          <p className="mt-6 text-sm text-muted-foreground">{t("personalHint")}</p>
        </CardContent>
      </Card>
    </div>
  )
}
