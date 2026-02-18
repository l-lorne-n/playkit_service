import { redirect } from "next/navigation"
import { getTitlesWithGamesByOwner } from "@playkit/db"
import { getCurrentRole, canAccessDashboard } from "@playkit/auth/server"
import { getOwnerContext } from "@/utils/owner"
import type { Metadata } from "next"
import { DashboardNewClient } from "./dashboard-new-client"

export const metadata: Metadata = {
  title: "PlayKit.ai - 控制台",
  description: "统一的游戏管理控制台",
}

interface DashboardPageProps {
  searchParams: Promise<{
    welcome?: string
    gameId?: string  // For backward compatibility
    view?: string    // For backward compatibility
  }>
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  // Get owner context (organization or personal workspace)
  let ownerId: string
  let userId: string
  try {
    const context = await getOwnerContext()
    ownerId = context.ownerId
    userId = context.userId
  } catch {
    redirect("/sign-in")
  }

  const userRole = await getCurrentRole()

  // Check if user has developer access
  if (!(await canAccessDashboard())) {
    redirect("/apply-developer")
  }

  // Await searchParams
  const params = await searchParams

  // Get titles with their games (channels) by owner
  const titles = await getTitlesWithGamesByOwner(ownerId)

  console.log(`[DASHBOARD] User ${userId} (owner: ${ownerId}) with role ${userRole} accessing dashboard root. Titles count: ${titles.length}`)

  const showWelcome = !!params.welcome

  return <DashboardNewClient titles={titles} showWelcome={showWelcome} />
}
