"use client"

import * as React from "react"
import { AlertTriangle } from "lucide-react"
import { Button, cn } from "@playkit/ui"

type ErrorStateProps = {
  title?: string
  message?: string
  onRetry?: () => void
  className?: string
}

export function ErrorState({
  title = "加载失败",
  message = "请稍后重试或联系管理员。",
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-destructive/40 px-6 py-12 text-center",
        className,
      )}
    >
      <AlertTriangle className="h-8 w-8 text-destructive" />
      <div className="text-base font-medium">{title}</div>
      <div className="max-w-md text-sm text-muted-foreground">{message}</div>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          重试
        </Button>
      ) : null}
    </div>
  )
}
