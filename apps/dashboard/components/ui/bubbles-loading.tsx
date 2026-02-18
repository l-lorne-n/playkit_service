import { cn } from "@/lib/utils"

interface BubblesLoadingProps {
  className?: string
  size?: "sm" | "md" | "lg"
}

/**
 * UI Enhancement: Animated loading bubbles
 * Borrowed from Lobe-Chat loading indicators
 */
export function BubblesLoading({ className, size = "md" }: BubblesLoadingProps) {
  const sizeClasses = {
    sm: "w-1.5 h-1.5",
    md: "w-2 h-2",
    lg: "w-3 h-3",
  }

  const gapClasses = {
    sm: "gap-1",
    md: "gap-1.5",
    lg: "gap-2",
  }

  return (
    <div className={cn("flex items-center", gapClasses[size], className)}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className={cn(
            sizeClasses[size],
            "rounded-full bg-current",
            "animate-bounce"
          )}
          style={{
            animationDelay: `${i * 150}ms`,
            animationDuration: "600ms",
          }}
        />
      ))}
    </div>
  )
}

/**
 * UI Enhancement: Pulsing dot loading indicator
 */
export function PulsingDots({ className, size = "md" }: BubblesLoadingProps) {
  const sizeClasses = {
    sm: "w-1 h-1",
    md: "w-1.5 h-1.5",
    lg: "w-2 h-2",
  }

  return (
    <div className={cn("flex items-center gap-1", className)}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className={cn(
            sizeClasses[size],
            "rounded-full bg-current",
            "animate-pulse"
          )}
          style={{
            animationDelay: `${i * 200}ms`,
          }}
        />
      ))}
    </div>
  )
}

/**
 * UI Enhancement: Spinner loading indicator
 */
export function Spinner({ className, size = "md" }: BubblesLoadingProps) {
  const sizeClasses = {
    sm: "w-4 h-4",
    md: "w-5 h-5",
    lg: "w-6 h-6",
  }

  return (
    <div
      className={cn(
        sizeClasses[size],
        "border-2 border-current border-t-transparent rounded-full animate-spin",
        className
      )}
    />
  )
}
