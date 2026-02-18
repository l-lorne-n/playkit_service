"use client"

import { motion } from "framer-motion"
import { ReactNode } from "react"
import { ErrorBoundary } from "@playkit/ui/error-boundary"

interface LayoutWrapperProps {
  children: ReactNode
  className?: string
  layoutId?: string
  delay?: number
}

// Subtle and purposeful layout animations
const containerVariants = {
  hidden: {
    opacity: 0,
    y: 8
  },
  visible: (delay: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.4,
      delay: delay * 0.1,
      ease: [0.25, 0.1, 0.25, 1.0] as const,
      staggerChildren: 0.05,
      delayChildren: delay * 0.1 + 0.1
    }
  })
}

const itemVariants = {
  hidden: { opacity: 0, y: 4 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.3,
      ease: "easeOut" as const
    }
  }
}

export function LayoutWrapper({ 
  children, 
  className = "", 
  layoutId,
  delay = 0 
}: LayoutWrapperProps) {
  return (
    <ErrorBoundary name={`LayoutWrapper-${layoutId || 'unnamed'}`}>
      <motion.div
        layoutId={layoutId}
        className={className}
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        custom={delay}
        layout
      >
        {children}
      </motion.div>
    </ErrorBoundary>
  )
}

export function LayoutItem({ 
  children, 
  className = "",
  layoutId
}: { 
  children: ReactNode
  className?: string
  layoutId?: string
}) {
  return (
    <ErrorBoundary name={`LayoutItem-${layoutId || 'unnamed'}`}>
      <motion.div
        layoutId={layoutId}
        className={className}
        variants={itemVariants}
        layout
      >
        {children}
      </motion.div>
    </ErrorBoundary>
  )
}