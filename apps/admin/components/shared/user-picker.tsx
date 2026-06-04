"use client"

import * as React from "react"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  InlineSpinner,
  Input,
} from "@playkit/ui"
import { Check } from "lucide-react"
import { searchUsersAction } from "@/app/(captain)/users/_actions"
import type { UserSearchRow } from "@/app/(captain)/users/_types"

type Props = {
  selected: UserSearchRow | null
  onSelect: (user: UserSearchRow | null) => void
  /** Optional: hide a user id from results (e.g. the current owner). */
  excludeId?: string
  placeholder?: string
}

/**
 * Debounced user search + single-select, backed by searchUsersAction
 * (replaces the deleted /api/admin/users/search dialog). Used by e.g. the
 * game-transfer flow to pick a new owner.
 */
export function UserPicker({
  selected,
  onSelect,
  excludeId,
  placeholder = "按姓名 / 邮箱 / 用户 ID 搜索……",
}: Props) {
  const [query, setQuery] = React.useState("")
  const [rows, setRows] = React.useState<UserSearchRow[]>([])
  const [loading, setLoading] = React.useState(false)

  React.useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setRows([])
      setLoading(false)
      return
    }
    setLoading(true)
    let cancelled = false
    const t = setTimeout(() => {
      searchUsersAction(q).then((res) => {
        if (cancelled) return
        setRows(res.ok ? res.data.filter((u) => u.id !== excludeId) : [])
        setLoading(false)
      })
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [query, excludeId])

  if (selected) {
    return (
      <div className="flex items-center justify-between rounded-md border p-2">
        <div className="flex items-center gap-2">
          <Avatar className="h-7 w-7">
            <AvatarImage src={selected.imageUrl ?? undefined} />
            <AvatarFallback>
              {selected.fullName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">
              {selected.fullName}
            </div>
            {selected.email ? (
              <div className="truncate text-xs text-muted-foreground">
                {selected.email}
              </div>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          className="text-xs text-muted-foreground hover:text-foreground"
          onClick={() => onSelect(null)}
        >
          更换
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <Input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={placeholder}
        autoFocus
      />
      {loading ? (
        <div className="flex items-center gap-2 px-1 py-2 text-sm text-muted-foreground">
          <InlineSpinner size="sm" />
          搜索中……
        </div>
      ) : rows.length > 0 ? (
        <ul className="max-h-56 divide-y overflow-y-auto rounded-md border">
          {rows.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                className="flex w-full items-center gap-2 px-2 py-2 text-left hover:bg-muted"
                onClick={() => onSelect(u)}
              >
                <Avatar className="h-7 w-7">
                  <AvatarImage src={u.imageUrl ?? undefined} />
                  <AvatarFallback>
                    {u.fullName.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{u.fullName}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {u.email ?? u.id}
                  </div>
                </div>
                <Check className="h-4 w-4 opacity-0" />
              </button>
            </li>
          ))}
        </ul>
      ) : query.trim().length >= 2 ? (
        <div className="px-1 py-2 text-sm text-muted-foreground">无匹配用户</div>
      ) : null}
    </div>
  )
}
