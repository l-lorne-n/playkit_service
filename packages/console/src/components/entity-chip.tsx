"use client"

import * as React from "react"
import Link from "next/link"
import { Avatar, AvatarFallback, AvatarImage, cn } from "@playkit/ui"

export type EntityChipProps = {
  /** Resolved display label (user name / org name). */
  label: string
  imageUrl?: string | null
  /** Avatar fallback text; defaults to the first char of `label`. */
  fallback?: string
  /** Node rendered in the avatar when there is no image (e.g. a building icon for orgs). */
  icon?: React.ReactNode
  /** When set, the whole chip becomes a client-side link to this route. */
  href?: string
  className?: string
  title?: string
  size?: "sm" | "md"
}

/**
 * Presentational inline identity pill (avatar + label), optionally clickable.
 * Resolution and link target are provided by the caller, so it can back both
 * the admin user/org chips and the dashboard's UserDisplay.
 */
export function EntityChip({
  label,
  imageUrl,
  fallback,
  icon,
  href,
  className,
  title,
  size = "sm",
}: EntityChipProps) {
  const avatarCls = size === "md" ? "h-6 w-6" : "h-5 w-5"
  const inner = (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border bg-muted/40 px-1.5 py-0.5 align-middle",
        href && "transition-colors hover:bg-muted",
        className,
      )}
      title={title ?? label}
    >
      <Avatar className={avatarCls}>
        {imageUrl ? <AvatarImage src={imageUrl} alt={label} /> : null}
        <AvatarFallback className="text-[10px]">
          {icon ?? fallback ?? label.charAt(0).toUpperCase() ?? "?"}
        </AvatarFallback>
      </Avatar>
      <span className="truncate text-xs">{label}</span>
    </span>
  )

  if (!href) return inner
  return (
    <Link
      href={href}
      className="inline-flex max-w-full"
      onClick={(e) => e.stopPropagation()}
    >
      {inner}
    </Link>
  )
}
