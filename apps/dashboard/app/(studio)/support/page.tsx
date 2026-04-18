import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadSupportBundle } from "./_loaders"
import { SupportPageClient } from "./_components/support-page-client"

export const metadata: Metadata = { title: "Support · PlayKit Studio" }
export const dynamic = "force-dynamic"

export default async function SupportPage() {
  await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const bundle = await loadSupportBundle()

  return <SupportPageClient bundle={bundle} />
}
