"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  cn,
} from "@playkit/ui"
import { useAction } from "@playkit/console/hooks"
import { inviteMemberAction } from "../_actions"
import type { GameRole } from "@playkit/db"
import type { OrgMemberCandidate } from "../_loaders"

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  gameId: string
  candidates: OrgMemberCandidate[]
}

const ROLES: GameRole[] = ["editor", "viewer", "owner"]

export function InviteDialog({ open, onOpenChange, gameId, candidates }: Props) {
  const t = useTranslations("dashboard.gameMembers")
  const [pickedUserId, setPickedUserId] = React.useState<string | null>(null)
  const [role, setRole] = React.useState<GameRole>("editor")
  const [search, setSearch] = React.useState("")

  const invite = useAction(inviteMemberAction, {
    successToast: t("toast.invited"),
    errorToast: true,
  })

  React.useEffect(() => {
    if (!open) {
      setPickedUserId(null)
      setRole("editor")
      setSearch("")
    }
  }, [open])

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return candidates
    return candidates.filter((c) => {
      const name = [c.firstName, c.lastName].filter(Boolean).join(" ").toLowerCase()
      const email = c.primaryEmail?.toLowerCase() ?? ""
      return name.includes(q) || email.includes(q)
    })
  }, [candidates, search])

  const onSubmit = async () => {
    if (!pickedUserId) return
    const r = await invite.run({ gameId, userId: pickedUserId, gameRole: role })
    if (r?.ok) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("invite.title")}</DialogTitle>
          <DialogDescription>{t("invite.description")}</DialogDescription>
        </DialogHeader>

        {candidates.length === 0 ? (
          <div className="rounded-md border border-dashed p-4 text-center text-[12px] text-muted-foreground">
            {t("invite.noCandidates")}
          </div>
        ) : (
          <>
            <div>
              <Label className="mb-1 block text-[12px]">{t("invite.searchLabel")}</Label>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("invite.searchPlaceholder")}
                className="h-9 text-[13px]"
              />
            </div>

            <div className="max-h-56 overflow-y-auto rounded-md border">
              {filtered.length === 0 ? (
                <div className="p-3 text-center text-[12px] text-muted-foreground">
                  {t("invite.noMatches")}
                </div>
              ) : (
                filtered.map((c) => {
                  const picked = pickedUserId === c.userId
                  const name = [c.firstName, c.lastName].filter(Boolean).join(" ")
                  return (
                    <button
                      key={c.userId}
                      type="button"
                      onClick={() => setPickedUserId(c.userId)}
                      className={cn(
                        "flex w-full items-center gap-3 border-b px-3 py-2 text-left transition-colors last:border-b-0",
                        picked ? "bg-accent" : "hover:bg-accent/50",
                      )}
                    >
                      <Avatar className="h-7 w-7 shrink-0">
                        {c.imageUrl ? <AvatarImage src={c.imageUrl} alt={name || c.userId} /> : null}
                        <AvatarFallback className="text-[10px]">
                          {(name || c.primaryEmail || c.userId).charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-medium">
                          {name || c.primaryEmail || c.userId}
                        </div>
                        {c.primaryEmail && name ? (
                          <div className="truncate text-[11px] text-muted-foreground">
                            {c.primaryEmail}
                          </div>
                        ) : null}
                      </div>
                    </button>
                  )
                })
              )}
            </div>

            <div>
              <Label className="mb-1 block text-[12px]">{t("invite.roleLabel")}</Label>
              <div className="flex flex-wrap gap-2">
                {ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className={cn(
                      "rounded-md border px-3 py-1 text-[12px] transition-colors",
                      role === r
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border hover:bg-accent",
                    )}
                  >
                    {t(`role.${r}`)}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {t(`roleDesc.${role}`)}
              </p>
            </div>
          </>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("invite.cancel")}
          </Button>
          <Button
            onClick={onSubmit}
            disabled={!pickedUserId || invite.isPending}
          >
            {t("invite.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
