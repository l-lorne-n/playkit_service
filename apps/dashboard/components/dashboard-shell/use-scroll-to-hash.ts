"use client"

import * as React from "react"

/**
 * Listens for `window.location.hash` (set by Cmd+K palette deep links like
 * `/observe/spend#cost-cards`) and scrolls the matching `#id` element into
 * view. Re-runs whenever the hash changes or `deps` change (e.g. when the
 * page's tab/data renders new sections).
 *
 * Pages registering palette entries must put `id="<the-hash>"` on the target
 * DOM node and call this hook once near the top of the page component.
 */
export function useScrollToHash(deps: React.DependencyList = []) {
  React.useEffect(() => {
    if (typeof window === "undefined") return

    function scrollToCurrentHash() {
      const raw = window.location.hash
      if (!raw || raw.length < 2) return
      const id = decodeURIComponent(raw.slice(1))
      // Defer one frame so the section has mounted after navigation.
      requestAnimationFrame(() => {
        const el = document.getElementById(id)
        if (!el) return
        el.scrollIntoView({ behavior: "smooth", block: "start" })
        // Best-effort focus for accessibility on focusable nodes.
        const focusable = el as HTMLElement & { focus?: () => void }
        if (typeof focusable.focus === "function") {
          focusable.focus({ preventScroll: true } as FocusOptions)
        }
      })
    }

    scrollToCurrentHash()
    window.addEventListener("hashchange", scrollToCurrentHash)
    return () => window.removeEventListener("hashchange", scrollToCurrentHash)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
