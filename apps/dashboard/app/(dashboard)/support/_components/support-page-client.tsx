"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import {
  Badge,
  Button,
  Card,
  CardContent,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui"
import {
  DataTable,
  type DataTableColumn,
  PageToolbar,
} from "@playkit/console/components"
import {
  AlertCircle,
  CheckCircle,
  Clock,
  HelpCircle,
  Plus,
  XCircle,
} from "lucide-react"
import type { SupportBundle, TicketRow } from "../_types"
import { CreateTicketDialog } from "./create-ticket-dialog"
import { TicketDetailSheet } from "./ticket-detail-sheet"

type Props = {
  bundle: SupportBundle
}

type StatusKey =
  | "open"
  | "pending"
  | "in_progress"
  | "resolved"
  | "closed"
  | "expired"

const STATUS_ICONS: Record<
  StatusKey,
  React.ComponentType<{ className?: string }>
> = {
  open: AlertCircle,
  pending: Clock,
  in_progress: Clock,
  resolved: CheckCircle,
  closed: CheckCircle,
  expired: XCircle,
}

const STATUS_TILE_COLORS: Record<StatusKey, string> = {
  open: "text-blue-600 dark:text-blue-400",
  pending: "text-yellow-600 dark:text-yellow-400",
  in_progress: "text-orange-600 dark:text-orange-400",
  resolved: "text-green-600 dark:text-green-400",
  closed: "text-slate-500 dark:text-slate-400",
  expired: "text-red-600 dark:text-red-400",
}

function StatsRow({
  stats,
  t,
}: {
  stats: SupportBundle["stats"]
  t: ReturnType<typeof useTranslations>
}) {
  // Highlight the 4 statuses users care most about.
  const highlighted: StatusKey[] = [
    "open",
    "pending",
    "in_progress",
    "resolved",
  ]
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <Card>
        <CardContent className="flex items-center gap-3 p-3">
          <HelpCircle className="h-5 w-5 text-muted-foreground" />
          <div>
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
              {t("stats.total")}
            </div>
            <div className="text-xl font-semibold tabular-nums">
              {stats.total}
            </div>
          </div>
        </CardContent>
      </Card>
      {highlighted.map((key) => {
        const Icon = STATUS_ICONS[key]
        return (
          <Card key={key}>
            <CardContent className="flex items-center gap-3 p-3">
              <Icon className={`h-5 w-5 ${STATUS_TILE_COLORS[key]}`} />
              <div>
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  {t(`stats.${key}`)}
                </div>
                <div className="text-xl font-semibold tabular-nums">
                  {stats.byStatus[key] ?? 0}
                </div>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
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

export function SupportPageClient({ bundle }: Props) {
  const t = useTranslations("dashboard.support")
  const [search, setSearch] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState<string>("all")
  const [priorityFilter, setPriorityFilter] = React.useState<string>("all")
  const [createOpen, setCreateOpen] = React.useState(false)
  const [selectedTicketId, setSelectedTicketId] = React.useState<
    string | null
  >(null)

  const filtered = React.useMemo(() => {
    let list = bundle.tickets
    const q = search.trim().toLowerCase()
    if (q) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.ticket_number.toLowerCase().includes(q),
      )
    }
    if (statusFilter !== "all") {
      list = list.filter((t) => t.status === statusFilter)
    }
    if (priorityFilter !== "all") {
      list = list.filter((t) => t.priority === priorityFilter)
    }
    return list
  }, [bundle.tickets, search, statusFilter, priorityFilter])

  const fmtDate = (d: string) => {
    if (!d) return "-"
    return new Date(d).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  }

  const columns: DataTableColumn<TicketRow>[] = [
    {
      key: "ticket_number",
      header: t("col.number"),
      width: "140px",
      cell: (row: TicketRow) => (
        <code className="text-[13px] font-mono tabular-nums">
          {row.ticket_number}
        </code>
      ),
    },
    {
      key: "title",
      header: t("col.title"),
      cell: (row: TicketRow) => (
        <span className="text-[13px] font-medium">{row.title}</span>
      ),
    },
    {
      key: "category",
      header: t("col.category"),
      width: "130px",
      cell: (row: TicketRow) => (
        <Badge variant="outline" className="text-[13px]">
          {row.category_name ?? "-"}
        </Badge>
      ),
    },
    {
      key: "priority",
      header: t("col.priority"),
      width: "100px",
      cell: (row: TicketRow) => (
        <span
          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${PRIORITY_COLORS[row.priority] ?? ""}`}
        >
          {t(`priority.${row.priority}`)}
        </span>
      ),
    },
    {
      key: "status",
      header: t("col.status"),
      width: "110px",
      cell: (row: TicketRow) => (
        <Badge
          variant={STATUS_VARIANTS[row.status] ?? "secondary"}
          className="text-[13px]"
        >
          {t(`status.${row.status}`)}
        </Badge>
      ),
    },
    {
      key: "created_at",
      header: t("col.createdAt"),
      width: "130px",
      cell: (row: TicketRow) => (
        <span className="text-[13px] tabular-nums text-muted-foreground">
          {fmtDate(row.created_at)}
        </span>
      ),
    },
    {
      key: "last_reply_at",
      header: t("col.lastReply"),
      width: "130px",
      cell: (row: TicketRow) => (
        <span className="text-[13px] tabular-nums text-muted-foreground">
          {fmtDate(row.last_reply_at)}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <StatsRow stats={bundle.stats} t={t} />
      <PageToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t("searchPlaceholder")}
        right={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            {t("newTicket")}
          </Button>
        }
      >
        {/* Status filter */}
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-[140px] text-[13px]">
            <SelectValue placeholder={t("filter.status")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("filter.allStatus")}</SelectItem>
            {(
              [
                "open",
                "pending",
                "in_progress",
                "resolved",
                "closed",
                "expired",
              ] as const
            ).map((s) => (
              <SelectItem key={s} value={s}>
                {t(`status.${s}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Priority filter */}
        <Select value={priorityFilter} onValueChange={setPriorityFilter}>
          <SelectTrigger className="h-9 w-[140px] text-[13px]">
            <SelectValue placeholder={t("filter.priority")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("filter.allPriority")}</SelectItem>
            {(["low", "medium", "high", "urgent"] as const).map((p) => (
              <SelectItem key={p} value={p}>
                {t(`priority.${p}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </PageToolbar>

      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(r) => r.id}
        onRowClick={(row) => setSelectedTicketId(row.id)}
        emptyTitle={t("empty.title")}
        emptyDescription={t("empty.description")}
        emptyAction={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            {t("newTicket")}
          </Button>
        }
      />

      {/* Create ticket dialog */}
      {createOpen ? (
        <CreateTicketDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          categories={bundle.categories}
        />
      ) : null}

      {/* Ticket detail sheet */}
      {selectedTicketId ? (
        <TicketDetailSheet
          ticketId={selectedTicketId}
          onClose={() => setSelectedTicketId(null)}
        />
      ) : null}
    </div>
  )
}
