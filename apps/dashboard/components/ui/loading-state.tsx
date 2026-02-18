"use client"

import { useState, useEffect } from "react"
import { AlertCircle, RefreshCw } from "lucide-react"
import { Button } from "@playkit/ui/button"
import { useTranslations } from "next-intl"

/**
 * LoadingState 统一加载状态组件
 *
 * 设计规范:
 * - 0-4秒: 显示 Skeleton 骨架屏
 * - >4秒: Skeleton + fade-in 提示文字
 * - error: 错误提示 + 重试按钮
 */
interface LoadingStateProps {
  /** Skeleton 骨架内容 */
  children: React.ReactNode
  /** 是否加载中 */
  loading: boolean
  /** 错误对象 */
  error?: Error | null
  /** 重试回调 */
  onRetry?: () => void
  /** 长时间加载提示文字 */
  slowLoadingText?: string
  /** 显示慢加载提示的延迟时间(ms)，默认 4000 */
  slowLoadingDelay?: number
}

export function LoadingState({
  children,
  loading,
  error,
  onRetry,
  slowLoadingText,
  slowLoadingDelay = 4000,
}: LoadingStateProps) {
  const t = useTranslations("common")
  const [showSlowMessage, setShowSlowMessage] = useState(false)

  const defaultSlowText = slowLoadingText || t("stillLoading")

  useEffect(() => {
    if (!loading) {
      setShowSlowMessage(false)
      return
    }
    const timer = setTimeout(() => setShowSlowMessage(true), slowLoadingDelay)
    return () => clearTimeout(timer)
  }, [loading, slowLoadingDelay])

  // 错误状态
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <AlertCircle className="h-8 w-8 text-destructive mb-2" />
        <p className="text-sm text-muted-foreground mb-4">
          {error.message || t("loadFailed")}
        </p>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw className="h-4 w-4 mr-2" />
            {t("retry")}
          </Button>
        )}
      </div>
    )
  }

  // 非加载状态，不渲染
  if (!loading) return null

  // 加载状态
  return (
    <div className="relative">
      {children}
      {showSlowMessage && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/50 animate-in fade-in duration-300">
          <span
            className="text-sm bg-gradient-to-r from-muted-foreground via-foreground to-muted-foreground bg-[length:200%_100%] bg-clip-text text-transparent animate-text-shimmer"
          >
            {defaultSlowText}
          </span>
        </div>
      )}
    </div>
  )
}

/**
 * 错误状态组件 (独立使用)
 */
interface ErrorStateProps {
  error?: Error | null
  message?: string
  onRetry?: () => void
}

export function ErrorState({ error, message, onRetry }: ErrorStateProps) {
  const t = useTranslations("common")

  return (
    <div className="flex flex-col items-center justify-center py-8 text-center">
      <AlertCircle className="h-8 w-8 text-destructive mb-2" />
      <p className="text-sm text-muted-foreground mb-4">
        {message || error?.message || t("loadFailed")}
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="h-4 w-4 mr-2" />
          {t("retry")}
        </Button>
      )}
    </div>
  )
}
