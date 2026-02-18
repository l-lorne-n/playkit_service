"use client"

import { useInViewport } from "@/hooks/use-in-viewport"
import { Skeleton } from "@playkit/ui/skeleton"

interface DashboardSectionWrapperProps {
  id: string
  groupLabel?: string
  isFirstInGroup?: boolean
  children: React.ReactNode
}

/**
 * Wrapper component for dashboard sections
 * - Provides id for scroll targeting
 * - Lazy loads content when approaching viewport
 */
export function DashboardSectionWrapper({
  id,
  children
}: DashboardSectionWrapperProps) {
  const [ref, isInView] = useInViewport<HTMLElement>({
    rootMargin: '200px', // Start loading 200px before entering viewport
    once: true // Once loaded, keep rendered
  })

  return (
    <section
      id={`section-${id}`}
      ref={ref}
      className="scroll-mt-20" // Leave space for sticky header when scrolling
    >
      {/* Section content with lazy loading */}
      <div className="pb-8">
        {isInView ? (
          children
        ) : (
          <SectionSkeleton />
        )}
      </div>
    </section>
  )
}

/**
 * Skeleton placeholder for sections that haven't loaded yet
 */
function SectionSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-72" />
      <div className="grid gap-4 mt-6">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    </div>
  )
}
