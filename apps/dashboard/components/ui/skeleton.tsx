import { cn } from "@/lib/utils"
import { Card, CardContent, CardHeader } from "@playkit/ui/card"

/**
 * Skeleton 骨架屏组件
 * 使用 shimmer 波浪动画效果，从左到右滑动
 */
function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-muted",
        "before:absolute before:inset-0",
        "before:-translate-x-full before:animate-shimmer",
        "before:bg-gradient-to-r before:from-transparent before:via-white/20 before:to-transparent",
        className
      )}
      {...props}
    />
  )
}

/**
 * 表格/列表行骨架
 * @param count - 行数，默认 5
 * @param height - 行高，默认 "h-12"
 */
interface SkeletonRowsProps {
  count?: number
  height?: string
}

function SkeletonRows({ count = 5, height = "h-12" }: SkeletonRowsProps) {
  return (
    <div className="space-y-3">
      {[...Array(count)].map((_, i) => (
        <Skeleton key={i} className={cn(height, "w-full")} />
      ))}
    </div>
  )
}

/**
 * 卡片骨架
 * 包含标题和内容区域的骨架
 */
function SkeletonCard({ className }: { className?: string }) {
  return (
    <Card className={className}>
      <CardHeader>
        <Skeleton className="h-6 w-32 mb-2" />
        <Skeleton className="h-4 w-full" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-20 w-full" />
      </CardContent>
    </Card>
  )
}

/**
 * 图表区域骨架
 * @param height - 高度，默认 "h-48"
 */
interface SkeletonChartProps {
  height?: string
  className?: string
}

function SkeletonChart({ height = "h-48", className }: SkeletonChartProps) {
  return (
    <Card className={className}>
      <CardContent className={cn("flex items-center justify-center p-6", height)}>
        <Skeleton className="h-full w-full" />
      </CardContent>
    </Card>
  )
}

/**
 * 模型卡片网格骨架
 * @param count - 卡片数量，默认 3
 * @param columns - 列数样式，默认 "md:grid-cols-3"
 */
interface SkeletonCardGridProps {
  count?: number
  columns?: string
}

function SkeletonCardGrid({ count = 3, columns = "md:grid-cols-3" }: SkeletonCardGridProps) {
  return (
    <div className={cn("grid grid-cols-1 gap-4", columns)}>
      {[...Array(count)].map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  )
}

export { Skeleton, SkeletonRows, SkeletonCard, SkeletonChart, SkeletonCardGrid }
