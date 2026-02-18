"use client"

import { useState, useEffect, useRef, RefObject } from 'react'

interface UseInViewportOptions {
  rootMargin?: string
  threshold?: number
  once?: boolean // If true, stops observing once element enters viewport
}

/**
 * Hook to detect if an element is in or near the viewport
 * Useful for lazy loading content
 */
export function useInViewport<T extends HTMLElement = HTMLElement>(
  options: UseInViewportOptions = {}
): [RefObject<T | null>, boolean] {
  const { rootMargin = '200px', threshold = 0, once = true } = options
  const ref = useRef<T>(null)
  const [isInView, setIsInView] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element) return

    // If already in view and once is true, no need to observe
    if (isInView && once) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true)
          if (once) {
            observer.disconnect()
          }
        } else if (!once) {
          setIsInView(false)
        }
      },
      { rootMargin, threshold }
    )

    observer.observe(element)

    return () => observer.disconnect()
  }, [rootMargin, threshold, once, isInView])

  return [ref, isInView]
}
