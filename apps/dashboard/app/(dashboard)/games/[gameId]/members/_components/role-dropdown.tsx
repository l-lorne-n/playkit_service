"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { ChevronDown, Trash2 } from "lucide-react"
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  cn,
} from "@playkit/ui"
import { useAction } from "@playkit/console/hooks"
import { removeMemberAction, updateMemberRoleAction } from "../_actions"
import type { GameRole } from "@playkit/db"

interface Props {
  gameId: string
  userId: string
  currentRole: GameRole
  canManage: boolean
  isSoleOwner: boolean
  isSelf: boolean
}

const ROLES: GameRole[] = ["owner", "editor", "viewer"]

export function RoleDropdown({
  gameId,
  userId,
  currentRole,
  canManage,
  isSoleOwner,
  isSelf,
}: Props) {
  const t = useTranslations("dashboard.gameMembers")
  const update = useAction(updateMemberRoleAction, {
    successToast: t("toast.roleUpdated"),
    errorToast: true,
  })
  const remove = useAction(removeMemberAction, {
    successToast: t("toast.removed"),
    errorToast: true,
  })

  // Read-only display when current user can't manage.
  if (!canManage) {
    return (
      <span className="text-[12px] text-muted-foreground">
        {t(`role.${currentRole}`)}
      </span>
    )
  }

  // Sole owner can't be demoted/removed: disable dropdown entirely.
  if (isSoleOwner) {
    return (
      <Button
        variant="ghost"
        size="sm"
        disabled
        className="h-7 gap-1 px-2 text-[12px]"
        title={t("soleOwnerHint")}
      >
        {t(`role.${currentRole}`)}
        <ChevronDown className="h-3 w-3 opacity-40" />
      </Button>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2 text-[12px]"
        >
          {t(`role.${currentRole}`)}
          <ChevronDown className="h-3 w-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel className="text-[11px] uppercase tracking-wide">
          {t("dropdown.changeRole")}
        </DropdownMenuLabel>
        {ROLES.map((r) => (
          <DropdownMenuItem
            key={r}
            disabled={r === currentRole}
            onSelect={() => update.run({ gameId, userId, gameRole: r })}
            className="flex flex-col items-start gap-0.5"
          >
            <span
              className={cn(
                "text-[12px] font-medium",
                r === currentRole && "text-primary",
              )}
            >
              {t(`role.${r}`)}
            </span>
            <span className="text-[10px] text-muted-foreground">
              {t(`roleDesc.${r}`)}
            </span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => remove.run({ gameId, userId })}
          className="gap-1.5 text-destructive focus:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {isSelf ? t("dropdown.leave") : t("dropdown.remove")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
