"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { motion } from "framer-motion"
import { Button } from "@playkit/ui/button"
import { ErrorBoundary } from "@playkit/ui/error-boundary"
import { useTranslations } from "next-intl"
import { canAccessDashboard, type UserRole } from "@/lib/auth-client"
import { dashboardUrl } from "@/lib/dashboard-url"
import { playerUrl } from "@/lib/player-url"

// Pixel-button styles shared with the signed-out entry buttons in the header.
const PRIMARY_CLS =
  "font-pixel bg-cyan-600 hover:bg-cyan-500 text-black border-b-2 border-cyan-800 active:border-b-0 active:translate-y-1 transition-all rounded-none"
const SECONDARY_CLS =
  "font-pixel bg-gray-800 text-white hover:bg-gray-700 border border-gray-600 rounded-none"

function NavButton({
  href,
  label,
  primary,
  name,
}: {
  href: string
  label: string
  primary: boolean
  name: string
}) {
  return (
    <Link href={href}>
      <ErrorBoundary name={name}>
        <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
          <Button size="sm" className={primary ? PRIMARY_CLS : SECONDARY_CLS}>
            {label}
          </Button>
        </motion.div>
      </ErrorBoundary>
    </Link>
  )
}

/**
 * Signed-in entry pair: "I'm a Developer" → dashboard, "I'm a Player" → player.
 *
 * Role decides emphasis AND order: dashboard-capable roles
 * (`canAccessDashboard`) see the developer button promoted to primary and
 * placed first; everyone else sees the player button promoted instead. Role is
 * fetched from the dashboard service (`/api/user/role`, forwarded same-origin).
 * Defaults to `player` until the role resolves — least-privilege, so a
 * developer briefly sees player-primary before it flips.
 */
export function AccessButtons() {
  const t = useTranslations("homepage.header")
  const [role, setRole] = useState<UserRole>("player")

  useEffect(() => {
    let active = true
    fetch("/api/user/role")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.role) setRole(d.role as UserRole)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const isDeveloper = canAccessDashboard(role)

  const developerButton = (
    <NavButton
      key="developer"
      href={dashboardUrl()}
      label={t("developer")}
      primary={isDeveloper}
      name="DashboardAccessButton"
    />
  )
  const playerButton = (
    <NavButton
      key="player"
      href={playerUrl()}
      label={t("player")}
      primary={!isDeveloper}
      name="PlayerAccessButton"
    />
  )

  return isDeveloper ? (
    <>
      {developerButton}
      {playerButton}
    </>
  ) : (
    <>
      {playerButton}
      {developerButton}
    </>
  )
}
