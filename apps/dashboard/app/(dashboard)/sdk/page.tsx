import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { SdkPageClient } from "./_components/sdk-page-client"

export const metadata: Metadata = { title: "SDK · PlayKit" }

export default async function SdkPage() {
  await requirePlatformRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])
  return <SdkPageClient />
}
