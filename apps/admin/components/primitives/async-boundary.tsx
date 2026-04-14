"use client"

import * as React from "react"
import { ErrorBoundary, Skeleton } from "@playkit/ui"
import { ErrorState } from "./error-state"
import { EmptyState } from "./empty-state"

type AsyncBoundaryProps = {
  isLoading?: boolean
  error?: unknown
  isEmpty?: boolean
  emptyTitle?: string
  emptyDescription?: string
  emptyAction?: React.ReactNode
  skeleton?: React.ReactNode
  onRetry?: () => void
  name?: string
  children: React.ReactNode
}

export function AsyncBoundary({
  isLoading,
  error,
  isEmpty,
  emptyTitle = "暂无数据",
  emptyDescription,
  emptyAction,
  skeleton,
  onRetry,
  name,
  children,
}: AsyncBoundaryProps) {
  return (
    <ErrorBoundary name={name ?? "AsyncBoundary"}>
      {isLoading ? (
        skeleton ?? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        )
      ) : error ? (
        <ErrorState
          message={error instanceof Error ? error.message : String(error)}
          onRetry={onRetry}
        />
      ) : isEmpty ? (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
        />
      ) : (
        children
      )}
    </ErrorBoundary>
  )
}
