"use client"

import { useState, useEffect, useRef } from 'react'

interface UseScrollSpyOptions {
  sectionIds: string[]
  rootMargin?: string
}

/**
 * Hook to track which section is currently visible in the viewport
 * Uses Intersection Observer to detect when sections enter/exit the viewport
 */
export function useScrollSpy({
  sectionIds,
  rootMargin = '-20% 0px -70% 0px'
}: UseScrollSpyOptions): string | null {
  const [activeSection, setActiveSection] = useState<string | null>(null)
  const observerRef = useRef<IntersectionObserver | null>(null)

  useEffect(() => {
    // Clean up previous observer
    if (observerRef.current) {
      observerRef.current.disconnect()
    }

    const callback: IntersectionObserverCallback = (entries) => {
      // Find sections that are intersecting
      const visibleEntries = entries.filter(entry => entry.isIntersecting)

      if (visibleEntries.length > 0) {
        // Select the one closest to the top of the viewport
        const topEntry = visibleEntries.reduce((prev, current) => {
          return prev.boundingClientRect.top < current.boundingClientRect.top
            ? prev
            : current
        })

        // Extract section id (remove "section-" prefix)
        const sectionId = topEntry.target.id.replace('section-', '')
        setActiveSection(sectionId)
      }
    }

    observerRef.current = new IntersectionObserver(callback, {
      rootMargin,
      threshold: [0, 0.1, 0.25, 0.5]
    })

    // Observe all sections
    sectionIds.forEach(id => {
      const element = document.getElementById(`section-${id}`)
      if (element) {
        observerRef.current?.observe(element)
      }
    })

    return () => {
      observerRef.current?.disconnect()
    }
  }, [sectionIds, rootMargin])

  return activeSection
}
