"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Crown } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage, cn } from "@playkit/ui"
import { RoleDropdown } from "./role-dropdown"
import type { MemberWithUser } from "../_loaders"

interface Props {
  members: MemberWithUser[]
  gameId: string
  currentUserId: string
  canManage: boolean
  ownerCount: number
}

function initials(firstName: string | null, lastName: string | null, email: string | null): string {
  const f = firstName?.charAt(0) ?? ""
  const l = lastName?.charAt(0) ?? ""
  if (f || l) return (f + l).toUpperCase()
  return email?.charAt(0).toUpperCase() ?? "?"
}

function displayName(m: MemberWithUser): string {
  if (m.user) {
    const parts = [m.user.firstName, m.user.lastName].filter(Boolean) as string[]
    if (parts.length > 0) return parts.join(" ")
    if (m.user.primaryEmail) return m.user.primaryEmail
  }
  return m.membership.user_id
}

export function MembersTable({
  members,
  gameId,
  currentUserId,
  canManage,
  ownerCount,
}: Props) {
  const t = useTranslations("dashboard.gameMembers")

  if (members.length === 0) {
    return (
      <div className="p-6 text-center text-[13px] text-muted-foreground">
        {t("empty")}
      </div>
    )
  }

  // Sort: owners first, then editors, then viewers; within role, oldest first.
  const sorted = React.useMemo(() => {
    const roleOrder: Record<string, number> = { owner: 0, editor: 1, viewer: 2 }
    return [...members].sort((a, b) => {
      const ra = roleOrder[a.membership.game_role] ?? 99
      const rb = roleOrder[b.membership.game_role] ?? 99
      if (ra !== rb) return ra - rb
      return a.membership.invited_at.localeCompare(b.membership.invited_at)
    })
  }, [members])

  return (
    <div className="divide-y">
      <div className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <div>{t("col.member")}</div>
        <div>{t("col.role")}</div>
      </div>
      {sorted.map((m) => {
        const isMe = m.membership.user_id === currentUserId
        const isSoleOwner = m.membership.game_role === "owner" && ownerCount <= 1
        return (
          <div
            key={m.membership.id}
            className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-3"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Avatar className="h-8 w-8 shrink-0">
                {m.user?.imageUrl ? (
                  <AvatarImage src={m.user.imageUrl} alt={displayName(m)} />
                ) : null}
                <AvatarFallback className="text-[11px]">
                  {initials(
                    m.user?.firstName ?? null,
                    m.user?.lastName ?? null,
                    m.user?.primaryEmail ?? null,
                  )}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 truncate text-[13px] font-medium">
                  <span className="truncate">{displayName(m)}</span>
                  {isMe && (
                    <span className="rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground">
                      {t("youBadge")}
                    </span>
                  )}
                  {isSoleOwner && (
                    <span
                      className="flex items-center gap-0.5 text-[10px] text-amber-500"
                      title={t("soleOwnerHint")}
                    >
                      <Crown className="h-3 w-3" />
                    </span>
                  )}
                </div>
                {m.user?.primaryEmail && m.user.primaryEmail !== displayName(m) ? (
                  <div className="truncate text-[11px] text-muted-foreground">
                    {m.user.primaryEmail}
                  </div>
                ) : null}
              </div>
            </div>
            <RoleDropdown
              gameId={gameId}
              userId={m.membership.user_id}
              currentRole={m.membership.game_role}
              canManage={canManage}
              isSoleOwner={isSoleOwner}
              isSelf={isMe}
            />
          </div>
        )
      })}
    </div>
  )
}
