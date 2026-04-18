import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadSpendView, parseSpendRange } from "./_loaders"
import { SpendPageClient } from "./_components/spend-page-client"
import { NoBuildState } from "../../monetize/_lib/no-build"

export const metadata: Metadata = { title: "Spend · PlayKit Studio" }
export const dynamic = "force-dynamic"

type SearchParams = { build?: string; range?: string }

export default async function SpendPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const { build, range } = await searchParams
  const parsedRange = parseSpendRange(range)
  const view = await loadSpendView(build ?? null, parsedRange)

  if (view.kind === "no-build") {
    return <NoBuildState />
  }

  return <SpendPageClient bundle={view.bundle} builds={view.builds} />
}
