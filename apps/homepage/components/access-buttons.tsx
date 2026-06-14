"use client"

import Link from "next/link"
import { motion } from "framer-motion"
import { Button } from "@playkit/ui/button"
import { ErrorBoundary } from "@playkit/ui/error-boundary"
import { useTranslations } from "next-intl"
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
 * Signed-in entry pair: Dashboard (build) + Player (play). Both surfaces are
 * open to every signed-in user — there is no developer/player identity, so the
 * buttons render in a fixed order with no role lookup.
 */
export function AccessButtons() {
  const t = useTranslations("homepage.header")
  return (
    <>
      <NavButton
        href={dashboardUrl()}
        label={t("developer")}
        primary
        name="DashboardAccessButton"
      />
      <NavButton
        href={playerUrl()}
        label={t("player")}
        primary={false}
        name="PlayerAccessButton"
      />
    </>
  )
}
