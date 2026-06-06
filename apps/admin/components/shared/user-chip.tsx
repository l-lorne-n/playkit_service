"use client"

import * as React from "react"
import { EntityChip } from "@playkit/console/components"
import { getUserBriefAction } from "@/app/(captain)/users/_actions"

type Brief = { name: string; imageUrl: string | null }

// Module-level cache so the same user id resolves once across many chips.
const cache = new Map<string, Brief>()

type Props = {
  userId: string
  /** Pre-resolved display info; when provided no fetch happens. */
  name?: string
  imageUrl?: string | null
  className?: string
}

/**
 * Inline, clickable user identity. Resolves name/avatar by id (cached) and
 * links to the user management page — so raw user ids never need to be shown.
 */
export function UserChip({ userId, name, imageUrl, className }: Props) {
  const [info, setInfo] = React.useState<Brief | null>(() =>
    name ? { name, imageUrl: imageUrl ?? null } : cache.get(userId) ?? null,
  )

  React.useEffect(() => {
    if (info || !userId) return
    if (userId === "system") {
      setInfo({ name: "系统自动化", imageUrl: null })
      return
    }
    let cancelled = false
    getUserBriefAction(userId).then((res) => {
      if (cancelled) return
      const next: Brief = res.ok
        ? { name: res.data.name, imageUrl: res.data.imageUrl }
        : { name: `${userId.slice(0, 10)}…`, imageUrl: null }
      if (res.ok) cache.set(userId, next)
      setInfo(next)
    })
    return () => {
      cancelled = true
    }
  }, [userId, info])

  return (
    <EntityChip
      label={info?.name ?? "加载中…"}
      imageUrl={info?.imageUrl}
      href={userId === "system" ? undefined : `/users/${userId}`}
      title={userId}
      className={className}
    />
  )
}
