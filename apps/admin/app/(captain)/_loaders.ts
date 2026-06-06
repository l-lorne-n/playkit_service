import "server-only"

import { createClerkClient } from "@clerk/nextjs/server"
import { getAdminStats, getAdminActions } from "@playkit/db"

export type OverviewActorInfo = {
  id: string
  displayName: string
  imageUrl: string | null
}

export type OverviewRecentAction = {
  id: string
  actionType: string
  targetType: string
  targetId: string
  adminUserId: string
  createdAt: string
}

export type AdminOverview = {
  stats: {
    totalUsers: number
    activeGames: number
    monthlyApiCalls: number
    availableGiftCodes: number
  }
  recentActions: OverviewRecentAction[]
  actors: Record<string, OverviewActorInfo>
}

const clerk = () =>
  createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })

async function loadActors(
  userIds: string[],
): Promise<Record<string, OverviewActorInfo>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)))
  if (unique.length === 0) return {}
  try {
    const list = await clerk().users.getUserList({
      userId: unique,
      limit: unique.length,
    })
    const map: Record<string, OverviewActorInfo> = {}
    for (const u of list.data) {
      const displayName =
        `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() ||
        u.emailAddresses?.[0]?.emailAddress ||
        u.id
      map[u.id] = { id: u.id, displayName, imageUrl: u.imageUrl ?? null }
    }
    return map
  } catch (err) {
    console.error("[overview] failed to resolve actors", err)
    return {}
  }
}

/**
 * RSC loader for the admin overview. Reads platform stats and the most recent
 * audited admin actions straight from @playkit/db (no client fetch to
 * /api/admin/stats), and resolves actor display names via Clerk — mirroring the
 * logs viewer's loader pattern. `userRole` scopes the user count the same way
 * getAdminStats does for the role hierarchy.
 */
export async function loadAdminOverview(
  userRole: string,
): Promise<AdminOverview> {
  const [stats, actions] = await Promise.all([
    getAdminStats(userRole),
    getAdminActions({ limit: 8 }),
  ])

  const recentActions: OverviewRecentAction[] = actions.map((a) => ({
    id: a.id,
    actionType: a.action_type,
    targetType: a.target_type,
    targetId: a.target_id,
    adminUserId: a.admin_user_id,
    createdAt: a.created_at,
  }))

  const actors = await loadActors(recentActions.map((a) => a.adminUserId))

  return {
    stats: {
      totalUsers: stats.totalUsers,
      activeGames: stats.activeGames,
      monthlyApiCalls: stats.monthlyApiCalls,
      availableGiftCodes: stats.availableGiftCodes,
    },
    recentActions,
    actors,
  }
}
