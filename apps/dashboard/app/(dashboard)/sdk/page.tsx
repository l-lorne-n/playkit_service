import type { Metadata } from "next"
import { requireDashboardAccess } from "@/utils/require-dashboard-access"
import { SdkPageClient } from "./_components/sdk-page-client"

export const metadata: Metadata = { title: "SDK · PlayKit" }

export default async function SdkPage() {
  await requireDashboardAccess()
  return <SdkPageClient />
}
