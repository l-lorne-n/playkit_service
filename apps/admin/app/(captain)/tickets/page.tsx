import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import {
  listCategories,
  listCategoryMaintainers,
  listTickets,
  loadTicketStats,
} from "./_loaders"
import { TicketsPageClient } from "./_components/tickets-page-client"
import type {
  CategoryMaintainerRow,
  TicketStatus,
} from "./_types"

export const metadata: Metadata = { title: "工单管理 · Playkit 管理控制台" }

type SearchParams = {
  q?: string
  page?: string
  pageSize?: string
  status?: string
  categoryId?: string
  tab?: string
}

const STATUS_SET = new Set<TicketStatus>([
  "open",
  "pending",
  "in_progress",
  "resolved",
  "closed",
  "expired",
])

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requirePlatformRole(["administrator", "super_admin", "creator"])
  const params = await searchParams
  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.min(100, Math.max(5, Number(params.pageSize) || 20))
  const search = params.q ?? ""
  const statusFilter = params.status ?? ""
  const categoryFilter = params.categoryId ?? ""
  const tab = ["overview", "list", "analytics"].includes(params.tab ?? "")
    ? params.tab!
    : "overview"

  const statusArg =
    statusFilter && STATUS_SET.has(statusFilter as TicketStatus)
      ? (statusFilter as TicketStatus)
      : undefined

  const [list, stats, categories] = await Promise.all([
    listTickets({
      page,
      pageSize,
      status: statusArg,
      categoryId: categoryFilter || undefined,
      search,
    }),
    loadTicketStats(),
    listCategories(),
  ])

  // 一次性加载所有分类的负责人
  const maintainersByCategory: Record<string, CategoryMaintainerRow[]> = {}
  await Promise.all(
    categories.map(async (c) => {
      maintainersByCategory[c.id] = await listCategoryMaintainers(c.id)
    }),
  )

  return (
    <TicketsPageClient
      list={list}
      stats={stats}
      categories={categories}
      maintainersByCategory={maintainersByCategory}
      page={page}
      pageSize={pageSize}
      search={search}
      statusFilter={statusFilter}
      categoryFilter={categoryFilter}
      tab={tab}
    />
  )
}
