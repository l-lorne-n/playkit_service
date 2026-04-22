import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { MicrobackendUsageSection } from "@/components/microbackend-usage-section"
import { NoBuildState } from "../../monetize/_lib/no-channel"

export const metadata: Metadata = { title: "Usage · PlayKit" }
export const dynamic = "force-dynamic"

export default async function UsagePage({
  searchParams,
}: {
  searchParams: Promise<{ channel?: string }>
}) {
  await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const { channel } = await searchParams
  if (!channel) {
    return <NoBuildState />
  }

  return (
    <div className="container max-w-5xl py-8 space-y-6">
      <MicrobackendUsageSection gameId={channel} />
    </div>
  )
}
