"use client"

import { useCallback, useMemo } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

export type TableState = {
  page: number
  pageSize: number
  search: string
  sort: string | null
  sortDir: "asc" | "desc"
  filters: Record<string, string>
}

export type TableStateUpdate = Partial<Omit<TableState, "filters">> & {
  filters?: Record<string, string | null>
}

const DEFAULT: TableState = {
  page: 1,
  pageSize: 20,
  search: "",
  sort: null,
  sortDir: "desc",
  filters: {},
}

const RESERVED = new Set(["page", "pageSize", "q", "sort", "dir"])

export function useTableState(defaults?: Partial<TableState>) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()

  const state = useMemo<TableState>(() => {
    const filters: Record<string, string> = {}
    for (const [k, v] of params.entries()) {
      if (!RESERVED.has(k) && v) filters[k] = v
    }
    return {
      page: Number(params.get("page")) || defaults?.page || DEFAULT.page,
      pageSize:
        Number(params.get("pageSize")) || defaults?.pageSize || DEFAULT.pageSize,
      search: params.get("q") ?? defaults?.search ?? DEFAULT.search,
      sort: params.get("sort") ?? defaults?.sort ?? null,
      sortDir:
        (params.get("dir") as "asc" | "desc") ??
        defaults?.sortDir ??
        DEFAULT.sortDir,
      filters: { ...(defaults?.filters ?? {}), ...filters },
    }
  }, [params, defaults])

  const update = useCallback(
    (patch: TableStateUpdate) => {
      const next = new URLSearchParams(params.toString())
      if (patch.page !== undefined) next.set("page", String(patch.page))
      if (patch.pageSize !== undefined)
        next.set("pageSize", String(patch.pageSize))
      if (patch.search !== undefined) {
        if (patch.search) next.set("q", patch.search)
        else next.delete("q")
        if (patch.page === undefined) next.set("page", "1")
      }
      if (patch.sort !== undefined) {
        if (patch.sort) next.set("sort", patch.sort)
        else next.delete("sort")
      }
      if (patch.sortDir !== undefined) next.set("dir", patch.sortDir)
      if (patch.filters) {
        for (const [k, v] of Object.entries(patch.filters)) {
          if (v === null || v === "") next.delete(k)
          else next.set(k, v)
        }
        if (patch.page === undefined) next.set("page", "1")
      }
      router.replace(`${pathname}?${next.toString()}`, { scroll: false })
    },
    [params, pathname, router],
  )

  return { state, update }
}
