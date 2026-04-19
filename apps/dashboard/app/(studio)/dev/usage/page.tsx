import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { getOwnerContext } from "@/utils/owner"
import { MicrobackendUsageSection } from "@/components/microbackend-usage-section"

export const metadata: Metadata = { title: "Usage · PlayKit Studio" }
export const dynamic = "force-dynamic"

export default async function UsagePage() {
  await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const { ownerId } = await getOwnerContext()

  return (
    <div className="container max-w-5xl py-8 space-y-6">
      <MicrobackendUsageSection gameId={ownerId} />
    </div>
  )
}
