import { notFound } from "next/navigation"
import { requireRole } from "@playkit/auth/server"
import { AdminNewClient } from "./admin-client"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Playkit - 管理控制台",
  description: "系统管理控制台 - 新版 UI",
}

export default async function NewAdminPage() {
  try {
    const { userId, userRole } = await requireRole(["maintainer", "administrator", "super_admin", "creator"])

    return <AdminNewClient userRole={userRole} />
  } catch (error) {
    notFound()
  }
}
