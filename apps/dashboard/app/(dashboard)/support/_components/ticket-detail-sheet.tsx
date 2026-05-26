"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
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
import {
  CheckCircle,
  Copy,
  RotateCcw,
  Send,
  XCircle,
} from "lucide-react"
import {
  closeTicketAction,
  loadTicketDetailAction,
  reopenTicketAction,
  replyToTicketAction,
  resolveTicketAction,
} from "../_actions"
import type { TicketReply, TicketWithDetails } from "@playkit/db"

type Props = {
  ticketId: string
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

const MAINTAINER_ROLES = new Set([
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
])

function initialOf(reply: TicketReply): string {
  const src = reply.author_name?.trim() || reply.author_email || "?"
  return src.charAt(0).toUpperCase()
}

export function TicketDetailSheet({ ticketId, onClose }: Props) {
  const t = useTranslations("dashboard.support")
  const [ticket, setTicket] = React.useState<TicketWithDetails | null>(null)
  const [replies, setReplies] = React.useState<TicketReply[]>([])
  const [loading, setLoading] = React.useState(true)
  const [replyContent, setReplyContent] = React.useState("")
  const repliesEndRef = React.useRef<HTMLDivElement | null>(null)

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

  const scrollToLatest = React.useCallback(() => {
    // Defer until after replies render
    window.setTimeout(() => {
      repliesEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }, 100)
  }, [])

  const { run: runReply, isPending: replyPending } = useAction(
    replyToTicketAction,
    {
      errorToast: true,
      successToast: t("detail.replySent"),
      onSuccess: () => {
        setReplyContent("")
        void loadTicket().then(scrollToLatest)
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

  const { run: runResolve, isPending: resolvePending } = useAction(
    resolveTicketAction,
    {
      errorToast: true,
      successToast: t("detail.ticketResolved"),
      onSuccess: () => void loadTicket(),
    },
  )

  const handleSendReply = React.useCallback(async () => {
    const trimmed = replyContent.trim()
    if (!trimmed || replyPending) return
    await runReply({ ticketId, content: trimmed })
  }, [replyContent, replyPending, runReply, ticketId])

  const handleReplyKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (
      e.key === "Enter" &&
      (e.ctrlKey || e.metaKey) &&
      replyContent.trim() &&
      !replyPending
    ) {
      e.preventDefault()
      void handleSendReply()
    }
  }

  const handleCopyNumber = () => {
    if (!ticket?.ticket_number) return
    try {
      void navigator.clipboard.writeText(ticket.ticket_number)
      toast.success(t("detail.numberCopied"))
    } catch {
      // ignore — clipboard unavailable
    }
  }

  const canResolve =
    ticket && ["open", "pending", "in_progress"].includes(ticket.status)
  const canClose =
    ticket && ["open", "pending", "in_progress", "resolved"].includes(ticket.status)
  const canReopen =
    ticket && ["resolved", "closed"].includes(ticket.status)
  const canReply =
    ticket && !["closed", "expired"].includes(ticket.status)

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
                <button
                  type="button"
                  onClick={handleCopyNumber}
                  className="inline-flex items-center gap-1 rounded border border-transparent px-1.5 py-0.5 font-mono text-[12px] tabular-nums text-muted-foreground transition-colors hover:border-border hover:bg-muted"
                  title={t("detail.copyNumber")}
                  aria-label={t("detail.copyNumber")}
                >
                  {ticket.ticket_number}
                  <Copy className="h-3 w-3" />
                </button>
                <span className="truncate">{ticket.title}</span>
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
                <span className="text-[12px] tabular-nums text-muted-foreground">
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
                <div className="mb-2 flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-400 text-[11px] font-medium text-white">
                    {(
                      ticket.submitter_name?.trim() ||
                      ticket.submitter_email ||
                      "?"
                    )
                      .charAt(0)
                      .toUpperCase()}
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium">
                        {ticket.submitter_name ?? ticket.submitter_email}
                      </span>
                      <Badge variant="outline" className="text-[11px]">
                        {t("detail.submitter")}
                      </Badge>
                    </div>
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {fmtDateTime(ticket.created_at)}
                    </span>
                  </div>
                </div>
                <p className="whitespace-pre-wrap pl-9 text-[13px] leading-relaxed">
                  {ticket.description}
                </p>
              </div>

              {/* Replies thread */}
              {replies.map((reply) => {
                if (reply.author_role === "system") {
                  return (
                    <div key={reply.id} className="py-1 text-center">
                      <span className="inline-block rounded-full bg-muted px-3 py-1 text-[11px] text-muted-foreground">
                        {reply.content} · {fmtDateTime(reply.created_at)}
                      </span>
                    </div>
                  )
                }

                const isMaintainer = MAINTAINER_ROLES.has(reply.author_role)

                return (
                  <div
                    key={reply.id}
                    className={
                      isMaintainer
                        ? "rounded-md border border-blue-100 border-l-4 border-l-blue-500 bg-blue-50/60 p-3 text-[13px] dark:border-blue-900 dark:bg-blue-950/30"
                        : "rounded-md border p-3 text-[13px]"
                    }
                  >
                    <div className="mb-2 flex items-center gap-2">
                      <div
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-medium text-white ${
                          isMaintainer ? "bg-blue-500" : "bg-slate-400"
                        }`}
                      >
                        {initialOf(reply)}
                      </div>
                      <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                          <span className="text-[13px] font-medium">
                            {reply.author_name ?? reply.author_email}
                          </span>
                          {isMaintainer ? (
                            <Badge variant="secondary" className="text-[10px]">
                              {t("detail.supportAgent")}
                            </Badge>
                          ) : null}
                        </div>
                        <span className="text-[11px] tabular-nums text-muted-foreground">
                          {fmtDateTime(reply.created_at)}
                        </span>
                      </div>
                    </div>
                    <p className="whitespace-pre-wrap pl-9 text-[13px] leading-relaxed">
                      {reply.content}
                    </p>
                  </div>
                )
              })}

              {replies.length === 0 ? (
                <p className="py-4 text-center text-[13px] text-muted-foreground">
                  {t("detail.noReplies")}
                </p>
              ) : null}

              <div ref={repliesEndRef} />
            </div>
          ) : null}
        </SheetBody>

        {/* Footer: reply composer + status actions */}
        {ticket && !loading ? (
          <SheetFooter className="flex-col gap-2 border-t pt-3">
            {/* Reply composer */}
            {canReply ? (
              <div className="flex w-full gap-2">
                <Textarea
                  value={replyContent}
                  onChange={(e) => setReplyContent(e.target.value)}
                  onKeyDown={handleReplyKeyDown}
                  placeholder={t("detail.replyPlaceholder")}
                  rows={2}
                  className="flex-1 text-[13px]"
                />
                <Button
                  size="sm"
                  disabled={replyPending || !replyContent.trim()}
                  onClick={() => void handleSendReply()}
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
            ) : null}

            {/* Status actions */}
            <div className="flex w-full items-center justify-end gap-2">
              {canResolve ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={resolvePending}
                  onClick={() => void runResolve({ ticketId })}
                >
                  {resolvePending ? (
                    <InlineSpinner size="sm" className="mr-1" />
                  ) : (
                    <CheckCircle className="mr-1 h-3.5 w-3.5" />
                  )}
                  {t("detail.resolveTicket")}
                </Button>
              ) : null}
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
