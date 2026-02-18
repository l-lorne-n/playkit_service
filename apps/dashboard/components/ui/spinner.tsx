import { cn } from "@/lib/utils"
import { Loader2 } from "lucide-react"

interface SpinnerProps {
  size?: "sm" | "md" | "lg"
  className?: string
  text?: string
}

const sizeMap = {
  sm: "w-4 h-4",
  md: "w-6 h-6", 
  lg: "w-8 h-8"
}

export function Spinner({ size = "md", className, text }: SpinnerProps) {
  return (
    <div className="flex items-center justify-center">
      <Loader2 className={cn("animate-spin", sizeMap[size], className)} />
      {text && <span className="ml-2 text-sm text-muted-foreground">{text}</span>}
    </div>
  )
}

// 常用的加载状态组件
export function LoadingSpinner({ text = "加载中...", className }: { text?: string; className?: string }) {
  return (
    <div className="flex items-center justify-center py-8">
      <Spinner size="md" text={text} className={className} />
    </div>
  )
}

// 内联加载图标（用于按钮等）
export function InlineSpinner({ size = "sm", className }: { size?: "sm" | "md"; className?: string }) {
  return <Loader2 className={cn("animate-spin", sizeMap[size], className)} />
}