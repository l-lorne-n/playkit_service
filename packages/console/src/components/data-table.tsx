"use client"

import * as React from "react"
import { ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react"
import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn,
} from "@playkit/ui"
import { EmptyState } from "./empty-state"

export type DataTableColumn<T> = {
  key: string
  header: React.ReactNode
  sortKey?: string
  width?: string
  className?: string
  align?: "left" | "center" | "right"
  cell: (row: T, index: number) => React.ReactNode
}

type DataTableProps<T> = {
  columns: DataTableColumn<T>[]
  rows: T[]
  rowKey: (row: T) => string
  isLoading?: boolean
  emptyTitle?: string
  emptyDescription?: string
  emptyAction?: React.ReactNode
  onRowClick?: (row: T) => void
  sort?: string | null
  sortDir?: "asc" | "desc"
  onSortChange?: (sort: string, dir: "asc" | "desc") => void
  className?: string
  /**
   * Renders a follow-up "expansion" row below each main row. Return `null`
   * when not expanded; the table inserts a full-width cell wrapping the node.
   */
  renderRowExtra?: (row: T, index: number) => React.ReactNode
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading,
  emptyTitle = "暂无数据",
  emptyDescription,
  emptyAction,
  onRowClick,
  sort,
  sortDir,
  onSortChange,
  className,
  renderRowExtra,
}: DataTableProps<T>) {
  const toggleSort = (col: DataTableColumn<T>) => {
    if (!col.sortKey || !onSortChange) return
    if (sort === col.sortKey) {
      onSortChange(col.sortKey, sortDir === "asc" ? "desc" : "asc")
    } else {
      onSortChange(col.sortKey, "desc")
    }
  }

  return (
    <div className={cn("overflow-x-auto rounded-md border", className)}>
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((col) => (
              <TableHead
                key={col.key}
                style={col.width ? { width: col.width } : undefined}
                className={cn(
                  col.align === "right" && "text-right",
                  col.align === "center" && "text-center",
                  col.className,
                )}
              >
                {col.sortKey && onSortChange ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="-ml-2 h-auto px-2 py-1 font-medium"
                    onClick={() => toggleSort(col)}
                  >
                    {col.header}
                    {sort === col.sortKey ? (
                      sortDir === "asc" ? (
                        <ChevronUp className="ml-1 h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="ml-1 h-3.5 w-3.5" />
                      )
                    ) : (
                      <ChevronsUpDown className="ml-1 h-3.5 w-3.5 opacity-50" />
                    )}
                  </Button>
                ) : (
                  col.header
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <TableRow key={`skeleton-${i}`}>
                {columns.map((col) => (
                  <TableCell key={col.key}>
                    <div className="h-4 animate-pulse rounded bg-muted" />
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="p-0">
                <EmptyState
                  title={emptyTitle}
                  description={emptyDescription}
                  action={emptyAction}
                  className="my-4 border-0"
                />
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row, i) => {
              const extra = renderRowExtra?.(row, i)
              return (
                <React.Fragment key={rowKey(row)}>
                  <TableRow
                    className={onRowClick ? "cursor-pointer" : undefined}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                  >
                    {columns.map((col) => (
                      <TableCell
                        key={col.key}
                        className={cn(
                          col.align === "right" && "text-right",
                          col.align === "center" && "text-center",
                          col.className,
                        )}
                      >
                        {col.cell(row, i)}
                      </TableCell>
                    ))}
                  </TableRow>
                  {extra ? (
                    <TableRow>
                      <TableCell colSpan={columns.length} className="p-0">
                        {extra}
                      </TableCell>
                    </TableRow>
                  ) : null}
                </React.Fragment>
              )
            })
          )}
        </TableBody>
      </Table>
    </div>
  )
}
