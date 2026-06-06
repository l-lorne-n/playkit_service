"use client"

import * as React from "react"
import { Building2 } from "lucide-react"
import { EntityChip } from "@playkit/console/components"
import { getOrgBriefAction } from "@/app/(captain)/organizations/_actions"

type Brief = { name: string; imageUrl: string | null }

const cache = new Map<string, Brief>()

type Props = {
  orgId: string
  name?: string
  imageUrl?: string | null
  className?: string
}

/**
 * Inline, clickable organization identity. Resolves name/avatar by id (cached)
 * and links to the organizations page with the org's detail open — so raw org
 * ids never need to be shown.
 */
export function OrgChip({ orgId, name, imageUrl, className }: Props) {
  const [info, setInfo] = React.useState<Brief | null>(() =>
    name ? { name, imageUrl: imageUrl ?? null } : cache.get(orgId) ?? null,
  )

  React.useEffect(() => {
    if (info || !orgId) return
    let cancelled = false
    getOrgBriefAction(orgId).then((res) => {
      if (cancelled) return
      const next: Brief = res.ok
        ? { name: res.data.name, imageUrl: res.data.imageUrl }
        : { name: `${orgId.slice(0, 12)}…`, imageUrl: null }
      if (res.ok) cache.set(orgId, next)
      setInfo(next)
    })
    return () => {
      cancelled = true
    }
  }, [orgId, info])

  return (
    <EntityChip
      label={info?.name ?? "加载中…"}
      imageUrl={info?.imageUrl}
      icon={<Building2 className="h-3 w-3" />}
      href={`/organizations?org=${orgId}`}
      title={orgId}
      className={className}
    />
  )
}
