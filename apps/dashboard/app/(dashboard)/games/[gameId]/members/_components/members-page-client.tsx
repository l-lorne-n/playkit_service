"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { UserPlus } from "lucide-react"
import { Button } from "@playkit/ui"
import { MembersTable } from "./members-table"
import { InviteDialog } from "./invite-dialog"
import type { MembersBootstrap } from "../_loaders"

interface Props {
  bootstrap: MembersBootstrap
  currentUserId: string
  canManage: boolean
}

export function MembersPageClient({ bootstrap, currentUserId, canManage }: Props) {
  const t = useTranslations("dashboard.gameMembers")
  const [inviteOpen, setInviteOpen] = React.useState(false)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{t("title")}</h1>
          <p className="text-[12px] text-muted-foreground">
            {t("subtitle", { game: bootstrap.gameName, count: bootstrap.members.length })}
          </p>
        </div>
        {canManage && (
          <Button
            size="sm"
            className="gap-1.5"
            onClick={() => setInviteOpen(true)}
            disabled={bootstrap.inviteCandidates.length === 0}
          >
            <UserPlus className="h-3.5 w-3.5" />
            {t("inviteButton")}
          </Button>
        )}
      </div>

      <div className="rounded-lg border bg-card">
        <MembersTable
          members={bootstrap.members}
          gameId={bootstrap.gameId}
          currentUserId={currentUserId}
          canManage={canManage}
          ownerCount={bootstrap.members.filter((m) => m.membership.game_role === "owner").length}
        />
      </div>

      {!bootstrap.isOrganization && (
        <p className="text-[12px] text-muted-foreground">
          {t("personalWorkspaceHint")}
        </p>
      )}

      {canManage && (
        <InviteDialog
          open={inviteOpen}
          onOpenChange={setInviteOpen}
          gameId={bootstrap.gameId}
          candidates={bootstrap.inviteCandidates}
        />
      )}
    </div>
  )
}
