import "server-only"
import { createClerkClient } from "@clerk/nextjs/server"
import { getAllGames } from "@playkit/db"
import type { GameListResult, GameRow } from "./_types"

const clerk = () =>
  createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })

export type GameStatusFilter = "all" | "active" | "suspended" | "hosted"

export async function listGames(params: {
  page: number
  pageSize: number
  search: string
  status: GameStatusFilter
}): Promise<GameListResult> {
  const { games, total } = await getAllGames({
    page: params.page,
    limit: params.pageSize,
    search: params.search,
    status: params.status,
  })

  // owner_id 是多租户模型的权威所有者（games.user_id 已废弃）。
  // 所有者可能是个人开发者(user_…) 或组织(org_…)，按 Clerk id 前缀分别解析。
  const ownerIds = Array.from(new Set(games.map((g) => g.owner_id ?? g.user_id)))
  const userIds = ownerIds.filter((id) => id.startsWith("user_"))
  const orgIds = ownerIds.filter((id) => id.startsWith("org_"))

  const ownerMap = new Map<
    string,
    { display: string; email: string | null; image: string | null }
  >()

  if (ownerIds.length > 0) {
    const cc = clerk()
    if (userIds.length > 0) {
      try {
        const list = await cc.users.getUserList({ userId: userIds, limit: userIds.length })
        for (const u of list.data) {
          const display =
            `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() ||
            u.emailAddresses?.[0]?.emailAddress ||
            u.id
          ownerMap.set(u.id, {
            display,
            email: u.emailAddresses?.[0]?.emailAddress ?? null,
            image: u.imageUrl ?? null,
          })
        }
      } catch (err) {
        console.error("[LOADER] games user-owner batch fetch failed", err)
      }
    }
    if (orgIds.length > 0) {
      await Promise.all(
        orgIds.map(async (orgId) => {
          try {
            const org = await cc.organizations.getOrganization({ organizationId: orgId })
            ownerMap.set(org.id, {
              display: org.name,
              email: null,
              image: org.imageUrl ?? null,
            })
          } catch (err) {
            console.error("[LOADER] games org-owner fetch failed", orgId, err)
          }
        }),
      )
    }
  }

  const rows: GameRow[] = games.map((g) => {
    const ownerId = g.owner_id ?? g.user_id
    const owner = ownerMap.get(ownerId)
    return {
      id: g.id,
      name: g.name,
      description: g.description ?? null,
      userId: ownerId,
      createdAt: g.created_at ?? null,
      updatedAt: g.updated_at ?? null,
      isSuspended: Boolean(g.is_suspended),
      suspensionReason: g.suspension_reason ?? null,
      discountRate: Number(g.discount_rate ?? 1),
      isHosted: Boolean(g.is_hosted),
      ownerType: ownerId.startsWith("org_") ? "org" : "user",
      ownerDisplay: owner?.display ?? ownerId,
      ownerEmail: owner?.email ?? null,
      ownerImage: owner?.image ?? null,
    }
  })

  return { rows, total }
}
