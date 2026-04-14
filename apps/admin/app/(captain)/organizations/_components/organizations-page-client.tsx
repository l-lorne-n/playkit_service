"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Building2, Gamepad2, Users, Wallet } from "lucide-react"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@playkit/ui"
import {
  DataTable,
  type DataTableColumn,
  DataTablePagination,
  PageToolbar,
} from "@/components/primitives"
import { useTableState } from "@/hooks/use-table-state"
import { formatDbTimestamp } from "@/lib/date-utils"
import { OrganizationDetailModal } from "@/components/admin/organization-detail-modal"
import type { OrgRow } from "../_types"

type Props = {
  rows: OrgRow[]
  total: number
  page: number
  pageSize: number
  search: string
  initialOrgId: string | null
}

export function OrganizationsPageClient({
  rows,
  total,
  page,
  pageSize,
  search,
  initialOrgId,
}: Props) {
  const router = useRouter()
  const { update } = useTableState({ page, pageSize, search })
  const [searchValue, setSearchValue] = React.useState(search)
  const [selectedId, setSelectedId] = React.useState<string | null>(initialOrgId)

  React.useEffect(() => setSearchValue(search), [search])
  React.useEffect(() => {
    if (searchValue === search) return
    const t = setTimeout(() => update({ search: searchValue, page: 1 }), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue])

  const formatUsd = (n: number) => `$${n.toFixed(2)}`

  const columns: DataTableColumn<OrgRow>[] = [
    {
      key: "org",
      header: "组织",
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar className="h-8 w-8">
            <AvatarImage src={row.imageUrl ?? undefined} alt={row.name} />
            <AvatarFallback>
              <Building2 className="h-4 w-4" />
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{row.name}</div>
            {row.slug ? (
              <div className="truncate text-xs text-muted-foreground">
                {row.slug}
              </div>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: "members",
      header: "成员",
      width: "110px",
      cell: (row) => (
        <div className="flex items-center gap-1 text-sm">
          <Users className="h-3.5 w-3.5 text-muted-foreground" />
          {row.membersCount}
        </div>
      ),
    },
    {
      key: "games",
      header: "游戏",
      width: "110px",
      cell: (row) => (
        <div className="flex items-center gap-1 text-sm">
          <Gamepad2 className="h-3.5 w-3.5 text-muted-foreground" />
          {row.gamesCount}
        </div>
      ),
    },
    {
      key: "balance",
      header: "钱包余额",
      width: "130px",
      align: "right",
      cell: (row) => (
        <span className="tabular-nums text-sm font-medium">
          {formatUsd(row.walletBalance)}
        </span>
      ),
    },
    {
      key: "overdraft",
      header: "透支额度",
      width: "130px",
      align: "right",
      cell: (row) => (
        <span className="tabular-nums text-sm text-muted-foreground">
          {formatUsd(row.maxOverdraft)}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "创建时间",
      width: "180px",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {formatDbTimestamp(row.createdAt)}
        </span>
      ),
    },
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle>组织管理</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <PageToolbar
          search={searchValue}
          onSearchChange={setSearchValue}
          searchPlaceholder="按组织名称、slug 搜索……"
        />
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          onRowClick={(r) => setSelectedId(r.id)}
          emptyTitle="没有匹配的组织"
        />
        <DataTablePagination
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={(p) => update({ page: p })}
        />
      </CardContent>

      <OrganizationDetailModal
        orgId={selectedId}
        open={selectedId !== null}
        onOpenChange={(o) => !o && setSelectedId(null)}
        onClose={() => setSelectedId(null)}
        onUpdated={() => router.refresh()}
      />
    </Card>
  )
}
