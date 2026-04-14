"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
} from "@playkit/ui"
import type { Roles } from "@playkit/auth"
import {
  DataTable,
  type DataTableColumn,
  DataTablePagination,
  PageToolbar,
} from "@/components/primitives"
import { useTableState } from "@/hooks/use-table-state"
import {
  getRoleIcon,
  getRoleColor,
  getRoleLabel,
} from "@/utils/role-helpers"
import { formatDbTimestamp } from "@/lib/date-utils"
import type { UserListRow } from "../_types"

type Props = {
  rows: UserListRow[]
  total: number
  page: number
  pageSize: number
  search: string
  viewerRole: Roles
}

export function UsersPageClient({
  rows,
  total,
  page,
  pageSize,
  search,
}: Props) {
  const router = useRouter()
  const { update } = useTableState({ page, pageSize, search })

  const [searchValue, setSearchValue] = React.useState(search)
  React.useEffect(() => setSearchValue(search), [search])

  React.useEffect(() => {
    if (searchValue === search) return
    const t = setTimeout(() => {
      update({ search: searchValue, page: 1 })
    }, 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue])

  const columns: DataTableColumn<UserListRow>[] = [
    {
      key: "user",
      header: "用户",
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar className="h-9 w-9">
            <AvatarImage src={row.imageUrl ?? undefined} alt={row.fullName} />
            <AvatarFallback>
              {row.fullName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{row.fullName}</div>
            <div className="truncate text-xs text-muted-foreground">
              {row.email ?? "—"}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "role",
      header: "角色",
      width: "160px",
      cell: (row) => (
        <Badge className={cn("gap-1", getRoleColor(row.role))}>
          {getRoleIcon(row.role)}
          <span>{getRoleLabel(row.role)}</span>
        </Badge>
      ),
    },
    {
      key: "status",
      header: "状态",
      width: "120px",
      cell: (row) =>
        row.banned ? (
          <Badge variant="destructive">已封禁</Badge>
        ) : row.emailVerified ? (
          <Badge variant="secondary">已验证</Badge>
        ) : (
          <Badge variant="outline">未验证</Badge>
        ),
    },
    {
      key: "createdAt",
      header: "注册时间",
      width: "180px",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {formatDbTimestamp(row.createdAt)}
        </span>
      ),
    },
    {
      key: "lastSignInAt",
      header: "最近登录",
      width: "180px",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.lastSignInAt ? formatDbTimestamp(row.lastSignInAt) : "—"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      width: "96px",
      align: "right",
      cell: (row) => (
        <Link
          href={`/users/${row.id}`}
          className="text-sm font-medium text-primary hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          查看
        </Link>
      ),
    },
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle>用户管理</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <PageToolbar
          search={searchValue}
          onSearchChange={setSearchValue}
          searchPlaceholder="按姓名、邮箱、ID 搜索……"
        />
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          onRowClick={(r) => router.push(`/users/${r.id}`)}
          emptyTitle="没有匹配的用户"
          emptyDescription="尝试调整搜索条件或清除筛选。"
        />
        <DataTablePagination
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={(p) => update({ page: p })}
        />
      </CardContent>
    </Card>
  )
}
