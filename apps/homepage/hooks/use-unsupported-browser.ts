"use client"

import { useState, useEffect } from "react"

export function useUnsupportedBrowser() {
  const [isLoading, setIsLoading] = useState(true)
  const [isUnsupported, setIsUnsupported] = useState(false)
  const [browserName, setBrowserName] = useState<string>("")

  useEffect(() => {
    // Check for unsupported browsers (IE, old Edge, etc.)
    const ua = navigator.userAgent
    const isIE = ua.indexOf("MSIE ") > -1 || ua.indexOf("Trident/") > -1
    const isOldEdge = ua.indexOf("Edge/") > -1 && ua.indexOf("Edg/") === -1

    setIsUnsupported(isIE || isOldEdge)
    if (isIE) setBrowserName("Internet Explorer")
    else if (isOldEdge) setBrowserName("Old Edge")
    setIsLoading(false)
  }, [])

  return { isUnsupported, browserName, isLoading }
}
