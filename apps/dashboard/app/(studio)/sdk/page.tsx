import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadSdkBundle } from "./_loaders"
import { SdkPageClient } from "./_components/sdk-page-client"
import { EmptyState } from "@playkit/console/components"

export const metadata: Metadata = { title: "SDK · PlayKit Studio" }
export const dynamic = "force-dynamic"

export default async function SdkPage() {
  await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])
  const bundle = await loadSdkBundle()
  if (!bundle) {
    return (
      <EmptyState
        title="Unable to load SDK data"
        description="Please try again later."
      />
    )
  }
  return <SdkPageClient bundle={bundle} />
}
