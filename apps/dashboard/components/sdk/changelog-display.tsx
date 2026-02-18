"use client"

import { useLocale } from "next-intl"

interface ChangelogDisplayProps {
  changelog: string | null
  className?: string
}

/**
 * Parse i18n changelog format: {"zh": "...", "en": "..."}
 * Falls back to: current locale -> en -> first available -> raw string
 */
function parseChangelog(changelog: string | null, locale: string): string {
  if (!changelog) return ''
  try {
    const parsed = JSON.parse(changelog)
    if (typeof parsed === 'object' && parsed !== null) {
      return parsed[locale] || parsed['en'] || Object.values(parsed)[0] as string || ''
    }
    return changelog
  } catch {
    // Not JSON, return as-is
    return changelog
  }
}

export function ChangelogDisplay({ changelog, className = "" }: ChangelogDisplayProps) {
  const locale = useLocale()
  const content = parseChangelog(changelog, locale)

  if (!content) {
    return null
  }

  return (
    <div className={`text-sm text-muted-foreground whitespace-pre-wrap ${className}`}>
      {content}
    </div>
  )
}
