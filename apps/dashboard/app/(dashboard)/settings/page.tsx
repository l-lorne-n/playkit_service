import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { SettingsPageClient } from "./_components/settings-page-client"

export const metadata: Metadata = {
  title: "Account Settings · PlayKit",
}
export const dynamic = "force-dynamic"

export default async function SettingsPage() {
  await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  return <SettingsPageClient />
}
