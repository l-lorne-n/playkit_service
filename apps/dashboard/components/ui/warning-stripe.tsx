"use client"

import { cn } from "@/lib/utils"
import { AlertTriangle } from "lucide-react"

interface WarningStripeProps {
  children: React.ReactNode
  className?: string
  showIcon?: boolean
}

export function WarningStripe({ children, className, showIcon = true }: WarningStripeProps) {
  return (
    <div 
      className={cn(
        "relative overflow-hidden rounded border border-red-300",
        className
      )}
      style={{
        background: `repeating-linear-gradient(45deg, transparent, transparent 10px, rgb(239, 68, 68) 10px, rgb(239, 68, 68) 20px), linear-gradient(rgb(254, 226, 226), rgb(220, 38, 38))`,
      }}
    >
      {showIcon && (
        <div className="absolute top-2 left-2 text-orange-600">
          <AlertTriangle className="w-4 h-4" />
        </div>
      )}
      <div className="relative z-10">
        {children}
      </div>
    </div>
  )
}