"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@playkit/ui/avatar"
import { Badge } from "@playkit/ui/badge"
import { Separator } from "@playkit/ui/separator"
import { Building2, User, Gamepad2, Wallet, Users, Calendar } from "lucide-react"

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
  if (props.kind === "organization") {
    const createdDate = new Date(props.orgCreatedAt).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    })

    return (
      <div className="space-y-4">
        <Card>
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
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
      <Card>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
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
