"use client"

import { useUnsupportedBrowser } from "@/hooks/use-unsupported-browser"
import { UnsupportedBrowserNotice } from "@/components/unsupported-browser-notice"

interface BrowserCheckProviderProps {
  children: React.ReactNode
}

export function BrowserCheckProvider({ children }: BrowserCheckProviderProps) {
  const { isUnsupported, browserName, isLoading } = useUnsupportedBrowser()

  // Still loading - render children to avoid flash
  if (isLoading) {
    return <>{children}</>
  }

  // Unsupported browser detected - show notice
  if (isUnsupported) {
    return <UnsupportedBrowserNotice browserName={browserName} />
  }

  // Supported browser - render children normally
  return <>{children}</>
}
