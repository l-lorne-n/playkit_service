"use client"

import * as React from "react"
import Link from "next/link"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@playkit/ui"
import {
  AlertTriangle,
  BarChart3,
  CheckCircle,
  Clock,
  MessageSquare,
  Ticket as TicketIcon,
  TrendingUp,
  User,
  UserPlus,
  XCircle,
} from "lucide-react"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  DataTablePagination,
  PageToolbar,
} from "@/components/primitives"
import { useTableState } from "@/hooks/use-table-state"
import { useAction } from "@/hooks/use-action"
import { formatDbTimestamp } from "@/lib/date-utils"
import { updateTicketStatusAction, expireInactiveTicketsAction } from "../_actions"
import { AssignTicketDialog } from "./assign-ticket-dialog"
import { CategoryMaintainerDialog } from "./category-maintainer-dialog"
import type {
  CategoryMaintainerRow,
  TicketCategoryRow,
  TicketListResult,
  TicketRow,
  TicketStatsPayload,
  TicketStatus,
} from "../_types"

const STATUS_META: Record<
  TicketStatus,
  { label: string; tone: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  open: { label: "待处理", tone: "bg-blue-100 text-blue-800", Icon: AlertTriangle },
  pending: { label: "等待回复", tone: "bg-yellow-100 text-yellow-800", Icon: Clock },
  in_progress: {
    label: "处理中",
    tone: "bg-orange-100 text-orange-800",
    Icon: Clock,
  },
  resolved: {
    label: "已解决",
    tone: "bg-green-100 text-green-800",
    Icon: CheckCircle,
  },
  closed: { label: "已关闭", tone: "bg-gray-100 text-gray-800", Icon: CheckCircle },
  expired: { label: "已过期", tone: "bg-red-100 text-red-800", Icon: XCircle },
}

const PRIORITY_LABEL: Record<string, string> = {
  low: "低",
  medium: "中",
  high: "高",
  urgent: "紧急",
}

type Props = {
  list: TicketListResult
  stats: TicketStatsPayload
  categories: TicketCategoryRow[]
  maintainersByCategory: Record<string, CategoryMaintainerRow[]>
  page: number
  pageSize: number
  search: string
  statusFilter: string
  categoryFilter: string
}

export function TicketsPageClient({
  list,
  stats,
  categories,
  maintainersByCategory,
  page,
  pageSize,
  search,
  statusFilter,
  categoryFilter,
}: Props) {
  const { update } = useTableState({ page, pageSize, search })
  const [searchValue, setSearchValue] = React.useState(search)
  const [assignTarget, setAssignTarget] = React.useState<TicketRow | null>(null)
  const [maintainerDialogOpen, setMaintainerDialogOpen] = React.useState(false)
  const [expireConfirmOpen, setExpireConfirmOpen] = React.useState(false)

  React.useEffect(() => setSearchValue(search), [search])
  React.useEffect(() => {
    if (searchValue === search) return
    const t = setTimeout(() => update({ search: searchValue, page: 1 }), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue])

  const statusAction = useAction(updateTicketStatusAction, {
    successToast: "状态已更新",
  })

  const columns: DataTableColumn<TicketRow>[] = [
    {
      key: "title",
      header: "工单",
      cell: (row) => (
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="font-medium">{row.title}</span>
            <Badge variant="outline" className="text-xs">
              {row.ticketNumber}
            </Badge>
          </div>
          <span className="mt-1 line-clamp-2 text-xs text-muted-foreground">
            {row.description}
          </span>
          <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <User className="h-3 w-3" />
              {row.submitterName || row.submitterEmail}
            </span>
            {row.replyCount > 0 ? (
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="h-3 w-3" />
                {row.replyCount} 回复
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: "category",
      header: "分类",
      width: "140px",
      cell: (row) => (
        <Badge variant="outline">{row.categoryName ?? "—"}</Badge>
      ),
    },
    {
      key: "priority",
      header: "优先级",
      width: "100px",
      cell: (row) => (
        <Badge variant="outline">{PRIORITY_LABEL[row.priority] ?? row.priority}</Badge>
      ),
    },
    {
      key: "status",
      header: "状态",
      width: "180px",
      cell: (row) => {
        const meta = STATUS_META[row.status]
        return (
          <Select
            value={row.status}
            onValueChange={(v) =>
              void statusAction.run({
                ticketId: row.id,
                status: v as TicketStatus,
              })
            }
          >
            <SelectTrigger className="h-8 w-[140px] text-xs">
              <SelectValue>
                <span className="inline-flex items-center gap-1">
                  <meta.Icon className="h-3 w-3" />
                  {meta.label}
                </span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="open">待处理</SelectItem>
              <SelectItem value="pending">等待回复</SelectItem>
              <SelectItem value="in_progress">处理中</SelectItem>
              <SelectItem value="resolved">已解决</SelectItem>
              <SelectItem value="closed">已关闭</SelectItem>
              <SelectItem value="expired">已过期</SelectItem>
            </SelectContent>
          </Select>
        )
      },
    },
    {
      key: "assigned",
      header: "指派",
      width: "120px",
      cell: (row) =>
        row.assignedTo ? (
          <Badge variant="secondary">已指派</Badge>
        ) : (
          <Badge variant="outline">未指派</Badge>
        ),
    },
    {
      key: "createdAt",
      header: "创建时间",
      width: "160px",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {formatDbTimestamp(row.createdAt, "zh-CN")}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      width: "130px",
      align: "right",
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              setAssignTarget(row)
            }}
            title="指派工单"
          >
            <UserPlus className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link
              href={`/support/tickets/${row.id}`}
              target="_blank"
              onClick={(e) => e.stopPropagation()}
            >
              查看
            </Link>
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <MessageSquare className="h-6 w-6" />
            工单管理
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            管理全部用户工单、分类与负责人。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMaintainerDialogOpen(true)}
          >
            <UserPlus className="mr-2 h-4 w-4" />
            管理负责人
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setExpireConfirmOpen(true)}
          >
            <Clock className="mr-2 h-4 w-4" />
            批量处理过期
          </Button>
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="overview">
            <BarChart3 className="mr-1 h-4 w-4" />
            概览
          </TabsTrigger>
          <TabsTrigger value="list">
            <TicketIcon className="mr-1 h-4 w-4" />
            工单列表
          </TabsTrigger>
          <TabsTrigger value="analytics">
            <TrendingUp className="mr-1 h-4 w-4" />
            数据分析
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <StatCard
              icon={<TicketIcon className="h-5 w-5 text-blue-600" />}
              label="总工单"
              value={stats.total.toString()}
            />
            <StatCard
              icon={<CheckCircle className="h-5 w-5 text-green-600" />}
              label="今日已解决"
              value={stats.recentActivity.todayResolved.toString()}
            />
            <StatCard
              icon={<AlertTriangle className="h-5 w-5 text-orange-600" />}
              label="今日新增"
              value={stats.recentActivity.todayCreated.toString()}
            />
            <StatCard
              icon={<Clock className="h-5 w-5 text-purple-600" />}
              label="平均响应时长"
              value={`${stats.recentActivity.avgResponseTime}h`}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">状态分布</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {Object.entries(stats.byStatus).map(([status, count]) => {
                    const meta = STATUS_META[status as TicketStatus]
                    return (
                      <div
                        key={status}
                        className="flex items-center justify-between"
                      >
                        <span className="inline-flex items-center gap-2 text-sm">
                          {meta ? <meta.Icon className="h-3 w-3" /> : null}
                          {meta?.label ?? status}
                        </span>
                        <Badge variant="outline">{count}</Badge>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">分类分布</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {Object.entries(stats.byCategory).map(([name, count]) => (
                    <div key={name} className="flex items-center justify-between">
                      <span className="text-sm">{name}</span>
                      <Badge variant="outline">{count}</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="list" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>工单列表</CardTitle>
              <CardDescription>搜索、筛选并管理工单状态。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <PageToolbar
                search={searchValue}
                onSearchChange={setSearchValue}
                searchPlaceholder="按标题、描述、工单号、邮箱搜索……"
                right={
                  <>
                    <Select
                      value={categoryFilter || "all"}
                      onValueChange={(v) =>
                        update({
                          filters: {
                            categoryId: v === "all" ? null : v,
                          },
                          page: 1,
                        })
                      }
                    >
                      <SelectTrigger className="h-9 w-40 text-xs">
                        <SelectValue placeholder="分类" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">所有分类</SelectItem>
                        {categories.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.description || c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={statusFilter || "all"}
                      onValueChange={(v) =>
                        update({
                          filters: {
                            status: v === "all" ? null : v,
                          },
                          page: 1,
                        })
                      }
                    >
                      <SelectTrigger className="h-9 w-32 text-xs">
                        <SelectValue placeholder="状态" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">所有状态</SelectItem>
                        <SelectItem value="open">待处理</SelectItem>
                        <SelectItem value="pending">等待回复</SelectItem>
                        <SelectItem value="in_progress">处理中</SelectItem>
                        <SelectItem value="resolved">已解决</SelectItem>
                        <SelectItem value="closed">已关闭</SelectItem>
                        <SelectItem value="expired">已过期</SelectItem>
                      </SelectContent>
                    </Select>
                  </>
                }
              />
              <DataTable
                columns={columns}
                rows={list.rows}
                rowKey={(r) => r.id}
                emptyTitle="暂无工单"
              />
              <DataTablePagination
                page={page}
                pageSize={pageSize}
                total={list.total}
                onPageChange={(p) => update({ page: p })}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analytics" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">优先级分布</CardTitle>
              <CardDescription>所有工单按优先级的分布。</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                {Object.entries(stats.byPriority).map(([p, count]) => (
                  <div key={p} className="rounded-md border p-3">
                    <div className="text-xs text-muted-foreground">
                      {PRIORITY_LABEL[p] ?? p}
                    </div>
                    <div className="text-2xl font-bold">{count}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">近 30 天概况</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                <div className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">今日新增</div>
                  <div className="text-2xl font-bold">
                    {stats.recentActivity.todayCreated}
                  </div>
                </div>
                <div className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">今日解决</div>
                  <div className="text-2xl font-bold">
                    {stats.recentActivity.todayResolved}
                  </div>
                </div>
                <div className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">平均响应时长</div>
                  <div className="text-2xl font-bold">
                    {stats.recentActivity.avgResponseTime}h
                  </div>
                </div>
                <div className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">满意度评分</div>
                  <div className="text-2xl font-bold">
                    {stats.recentActivity.satisfactionScore}/5
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {assignTarget ? (
        <AssignTicketDialog
          open
          onOpenChange={(o) => !o && setAssignTarget(null)}
          ticket={assignTarget}
          maintainers={maintainersByCategory[assignTarget.categoryId] ?? []}
        />
      ) : null}

      {maintainerDialogOpen ? (
        <CategoryMaintainerDialog
          open={maintainerDialogOpen}
          onOpenChange={setMaintainerDialogOpen}
          categories={categories}
          maintainersByCategory={maintainersByCategory}
        />
      ) : null}

      {expireConfirmOpen ? (
        <ConfirmDialog
          open={expireConfirmOpen}
          onOpenChange={setExpireConfirmOpen}
          title="批量过期工单"
          description={
            <p>将超过 3 天未响应的工单置为「已过期」，此操作将写入审计日志。</p>
          }
          confirmLabel="开始处理"
          action={() => expireInactiveTicketsAction({ days: 3 })}
          successToast="过期处理完成"
        />
      ) : null}
    </div>
  )
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: string
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
          {icon}
        </div>
        <div>
          <div className="text-2xl font-bold">{value}</div>
          <div className="text-xs text-muted-foreground">{label}</div>
        </div>
      </CardContent>
    </Card>
  )
}
