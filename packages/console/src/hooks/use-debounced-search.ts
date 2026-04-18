import { useState, useEffect, useCallback } from "react"

/**
 * Hook that manages a debounced search input. Keeps a local input value in sync
 * with an external `search` prop and fires `onUpdate` after `delay` ms of
 * inactivity. Automatically resets the page to 1 on search change.
 */
export function useDebouncedSearch(
  externalSearch: string,
  onUpdate: (update: { search: string; page: 1 }) => void,
  delay = 300,
): [string, (value: string) => void] {
  const [value, setValue] = useState(externalSearch)

  // Sync from external (e.g. URL change, back/forward navigation)
  useEffect(() => setValue(externalSearch), [externalSearch])

  useEffect(() => {
    if (value === externalSearch) return
    const t = setTimeout(() => onUpdate({ search: value, page: 1 }), delay)
    return () => clearTimeout(t)
    // Only re-run when the local value changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  return [value, setValue]
}
