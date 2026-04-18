"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import {
  Badge,
  Button,
  InlineSpinner,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Textarea,
} from "@playkit/ui"
import { useAction } from "@playkit/console/hooks"
import { Send, RotateCcw, XCircle } from "lucide-react"
import {
  replyToTicketAction,
  closeTicketAction,
  reopenTicketAction,
  loadTicketDetailAction,
} from "../_actions"
import type { TicketWithDetails, TicketReply } from "@playkit/db"

type Props = {
  ticketId: string
  isAdmin: boolean
  onClose: () => void
}

const PRIORITY_COLORS: Record<string, string> = {
  low: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  medium:
    "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  high: "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
  urgent:
    "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
}

const STATUS_VARIANTS: Record<
  string,
  "default" | "secondary" | "outline" | "destructive"
> = {
  open: "default",
  pending: "secondary",
  in_progress: "default",
  resolved: "outline",
  closed: "secondary",
  expired: "destructive",
}

const ROLE_VARIANTS: Record<
  string,
  "default" | "secondary" | "outline" | "destructive"
> = {
  developer: "outline",
  maintainer: "secondary",
  administrator: "default",
  super_admin: "default",
  creator: "default",
}

export function TicketDetailSheet({ ticketId, isAdmin, onClose }: Props) {
  const t = useTranslations("studio.support")
  const [ticket, setTicket] = React.useState<TicketWithDetails | null>(null)
  const [replies, setReplies] = React.useState<TicketReply[]>([])
  const [loading, setLoading] = React.useState(true)
  const [replyContent, setReplyContent] = React.useState("")

  const loadTicket = React.useCallback(async () => {
    setLoading(true)
    try {
      const r = await loadTicketDetailAction({ ticketId })
      if (r.ok) {
        setTicket(r.data.ticket)
        setReplies(r.data.replies)
      }
    } finally {
      setLoading(false)
    }
  }, [ticketId])

  React.useEffect(() => {
    void loadTicket()
  }, [loadTicket])

  const { run: runReply, isPending: replyPending } = useAction(
    replyToTicketAction,
    {
      errorToast: true,
      successToast: t("detail.replySent"),
      onSuccess: () => {
        setReplyContent("")
        void loadTicket()
      },
    },
  )

  const { run: runClose, isPending: closePending } = useAction(
    closeTicketAction,
    {
      errorToast: true,
      successToast: t("detail.ticketClosed"),
      onSuccess: () => void loadTicket(),
    },
  )

  const { run: runReopen, isPending: reopenPending } = useAction(
    reopenTicketAction,
    {
      errorToast: true,
      successToast: t("detail.ticketReopened"),
      onSuccess: () => void loadTicket(),
    },
  )

  const handleSendReply = async () => {
    if (!replyContent.trim()) return
    await runReply({ ticketId, content: replyContent.trim() })
  }

  const canClose =
    ticket &&
    ["open", "pending", "in_progress"].includes(ticket.status)
  const canReopen =
    ticket && ["resolved", "closed"].includes(ticket.status)

  const fmtDateTime = (d: string) => {
    if (!d) return "-"
    return new Date(d).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="flex flex-col sm:max-w-xl"
      >
        <SheetHeader>
          {loading || !ticket ? (
            <>
              <SheetTitle>{t("detail.loading")}</SheetTitle>
              <SheetDescription />
            </>
          ) : (
            <>
              <SheetTitle className="flex items-center gap-2 text-base">
                <code className="text-[13px] font-mono tabular-nums text-muted-foreground">
                  {ticket.ticket_number}
                </code>
                {ticket.title}
              </SheetTitle>
              <SheetDescription className="sr-only">
                {t("detail.sheetDescription")}
              </SheetDescription>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={STATUS_VARIANTS[ticket.status] ?? "secondary"}
                >
                  {t(`status.${ticket.status}`)}
                </Badge>
                <span
                  className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${PRIORITY_COLORS[ticket.priority] ?? ""}`}
                >
                  {t(`priority.${ticket.priority}`)}
                </span>
                {ticket.category_name ? (
                  <Badge variant="outline">{ticket.category_name}</Badge>
                ) : null}
                <span className="text-[13px] tabular-nums text-muted-foreground">
                  {fmtDateTime(ticket.created_at)}
                </span>
              </div>
            </>
          )}
        </SheetHeader>

        <SheetBody>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <InlineSpinner size="md" />
            </div>
          ) : ticket ? (
            <div className="space-y-3 py-2">
              {/* Original description */}
              <div className="rounded-md border bg-muted/30 p-3 text-[13px]">
                <div className="mb-1 flex items-center gap-2">
                  <span className="font-medium">
                    {ticket.submitter_name ?? ticket.submitter_email}
                  </span>
                  <Badge variant="outline" className="text-[11px]">
                    {t("detail.submitter")}
                  </Badge>
                  <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">
                    {fmtDateTime(ticket.created_at)}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-[13px] leading-relaxed">
                  {ticket.description}
                </p>
              </div>

              {/* Replies thread */}
              {replies.map((reply) => (
                <div
                  key={reply.id}
                  className="rounded-md border p-3 text-[13px]"
                >
                  <div className="mb-1 flex items-center gap-2">
                    <span className="font-medium">
                      {reply.author_name ?? reply.author_email}
                    </span>
                    <Badge
                      variant={
                        ROLE_VARIANTS[reply.author_role] ?? "secondary"
                      }
                      className="text-[11px]"
                    >
                      {reply.author_role}
                    </Badge>
                    <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">
                      {fmtDateTime(reply.created_at)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed">
                    {reply.content}
                  </p>
                </div>
              ))}

              {replies.length === 0 ? (
                <p className="py-4 text-center text-[13px] text-muted-foreground">
                  {t("detail.noReplies")}
                </p>
              ) : null}
            </div>
          ) : null}
        </SheetBody>

        {/* Footer: reply composer + status actions */}
        {ticket && !loading ? (
          <SheetFooter className="flex-col gap-2 border-t pt-3">
            {/* Reply composer */}
            <div className="flex w-full gap-2">
              <Textarea
                value={replyContent}
                onChange={(e) => setReplyContent(e.target.value)}
                placeholder={t("detail.replyPlaceholder")}
                rows={2}
                className="flex-1 text-[13px]"
              />
              <Button
                size="sm"
                disabled={replyPending || !replyContent.trim()}
                onClick={handleSendReply}
                className="self-end"
              >
                {replyPending ? (
                  <InlineSpinner size="sm" className="mr-1" />
                ) : (
                  <Send className="mr-1 h-3.5 w-3.5" />
                )}
                {t("detail.send")}
              </Button>
            </div>

            {/* Status actions */}
            <div className="flex w-full items-center justify-end gap-2">
              {canClose ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={closePending}
                  onClick={() => void runClose({ ticketId })}
                >
                  {closePending ? (
                    <InlineSpinner size="sm" className="mr-1" />
                  ) : (
                    <XCircle className="mr-1 h-3.5 w-3.5" />
                  )}
                  {t("detail.closeTicket")}
                </Button>
              ) : null}
              {canReopen ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={reopenPending}
                  onClick={() => void runReopen({ ticketId })}
                >
                  {reopenPending ? (
                    <InlineSpinner size="sm" className="mr-1" />
                  ) : (
                    <RotateCcw className="mr-1 h-3.5 w-3.5" />
                  )}
                  {t("detail.reopenTicket")}
                </Button>
              ) : null}
            </div>
          </SheetFooter>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
