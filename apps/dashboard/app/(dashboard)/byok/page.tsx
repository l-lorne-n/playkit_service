import type { Metadata } from "next"
import { requireDashboardAccess } from "@/utils/require-dashboard-access"
import { loadByokView } from "./_loaders"
import { ByokPageClient } from "./_components/byok-page-client"

export const metadata: Metadata = { title: "Provider Keys · PlayKit" }
export const dynamic = "force-dynamic"

export default async function ByokPage() {
  await requireDashboardAccess()
  const view = await loadByokView()
  return <ByokPageClient view={view} />
}
