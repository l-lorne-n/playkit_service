"use client"

import { motion, useMotionValue, useTransform, animate, useInView } from "framer-motion"
import { useEffect, useRef, useState } from "react"

interface AnimatedCounterProps {
  value: number
  duration?: number
  format?: (value: number) => string
  className?: string
}

export function AnimatedCounter({ 
  value, 
  duration = 2, 
  format = (val) => val.toString(),
  className = ""
}: AnimatedCounterProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const isInView = useInView(ref, { once: true, margin: "-100px" })
  const motionValue = useMotionValue(0)
  const [displayValue, setDisplayValue] = useState("0")
  const [isMounted, setIsMounted] = useState(false)

  // Ensure client-side rendering
  useEffect(() => {
    setIsMounted(true)
  }, [])

  useEffect(() => {
    if (isInView && value >= 0) {
      const controls = animate(motionValue, value, {
        duration,
        ease: [0.25, 0.1, 0.25, 1.0] // Custom easing for premium feel
      })

      // Subscribe to motion value changes
      const unsubscribe = motionValue.on("change", (latest) => {
        const rounded = Math.round(latest)
        setDisplayValue(format(rounded))
      })

      return () => {
        controls.stop()
        unsubscribe()
      }
    } else if (!isInView) {
      // Set initial value when not in view
      setDisplayValue(format(0))
    }
  }, [isInView, value, duration, motionValue, format])

  // Handle the case where value is 0 - show 0 immediately
  useEffect(() => {
    if (value === 0) {
      setDisplayValue(format(0))
    }
  }, [value, format])

  // Prevent hydration mismatch by not rendering until mounted
  if (!isMounted) {
    return (
      <span className={className}>
        {format(0)}
      </span>
    )
  }

  return (
    <motion.span 
      ref={ref}
      className={className}
      initial={{ opacity: 0, y: 20 }}
      animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
    >
      {displayValue}
    </motion.span>
  )
}