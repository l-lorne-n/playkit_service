"use client"

import { useState, useEffect } from "react"

interface SimpleCounterProps {
  value: number
  duration?: number
  format?: (value: number) => string
  className?: string
}

export function SimpleCounter({ 
  value, 
  duration = 2, 
  format = (val) => val.toString(),
  className = ""
}: SimpleCounterProps) {
  const [displayValue, setDisplayValue] = useState(0)
  const [isMounted, setIsMounted] = useState(false)

  useEffect(() => {
    setIsMounted(true)
  }, [])

  useEffect(() => {
    if (!isMounted) return

    // Handle immediate value setting for zero or negative values
    if (value <= 0) {
      setDisplayValue(Math.max(0, value))
      return
    }

    let startTime: number | null = null
    let animationFrame: number

    const animate = (timestamp: number) => {
      if (!startTime) startTime = timestamp
      
      const progress = Math.min((timestamp - startTime) / (duration * 1000), 1)
      const currentValue = Math.round(progress * value)
      
      setDisplayValue(currentValue)
      
      if (progress < 1) {
        animationFrame = requestAnimationFrame(animate)
      }
    }

    animationFrame = requestAnimationFrame(animate)

    return () => {
      if (animationFrame) {
        cancelAnimationFrame(animationFrame)
      }
    }
  }, [value, duration, isMounted])

  if (!isMounted) {
    return <span className={className}>0</span>
  }

  return (
    <span className={className}>
      {format(displayValue)}
    </span>
  )
}