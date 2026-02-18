import { redirect } from "next/navigation"
import { getTitlesWithGamesByOwner } from "@playkit/db"
import { getCurrentRole, canAccessDashboard } from "@playkit/auth/server"
import { getOwnerContext } from "@/utils/owner"
import type { Metadata } from "next"
import { DashboardNewClient } from "../../../../dashboard-new-client"

export const metadata: Metadata = {
  title: "PlayKit.ai - 控制台",
  description: "统一的游戏管理控制台",
}

interface DashboardGamePageProps {
  params: Promise<{
    titleId: string
    gameId: string
  }>
  searchParams: Promise<{
    view?: string
    welcome?: string
  }>
}

export default async function DashboardGamePage({ params, searchParams }: DashboardGamePageProps) {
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

  // Await params and searchParams
  const { titleId, gameId } = await params
  const queryParams = await searchParams

  // Get titles with their games (channels) by owner
  const titles = await getTitlesWithGamesByOwner(ownerId)

  // Validate that the titleId and gameId exist and belong to the user
  const targetTitle = titles.find((t: { id: string }) => t.id === titleId)
  if (!targetTitle) {
    // Title not found, redirect to dashboard root (which will select first game)
    console.log(`[DASHBOARD] Title ${titleId} not found for user ${userId}, redirecting to dashboard`)
    redirect("/dashboard")
  }

  const targetGame = targetTitle.games.find((g: { id: string }) => g.id === gameId)
  if (!targetGame) {
    // Game not found in this title, redirect to first game of this title or dashboard root
    console.log(`[DASHBOARD] Game ${gameId} not found in title ${titleId} for user ${userId}`)
    if (targetTitle.games.length > 0) {
      redirect(`/dashboard/title/${titleId}/game/${targetTitle.games[0].id}`)
    } else {
      redirect("/dashboard")
    }
  }

  // Check for welcome banner
  const showWelcome = !!queryParams.welcome

  console.log(`[DASHBOARD] User ${userId} (owner: ${ownerId}) with role ${userRole} accessing title ${titleId}, game ${gameId}. Titles count: ${titles.length}`)

  return (
    <DashboardNewClient 
      titles={titles} 
      showWelcome={showWelcome}
      initialTitleId={titleId}
      initialGameId={gameId}
    />
  )
}

