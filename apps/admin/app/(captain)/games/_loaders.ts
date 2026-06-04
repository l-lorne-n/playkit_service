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
  const ownerIds = Array.from(new Set(games.map((g) => g.owner_id ?? g.user_id)))
  const userMap = new Map<
    string,
    { display: string; email: string | null; image: string | null }
  >()

  if (ownerIds.length > 0) {
    try {
      const cc = clerk()
      const list = await cc.users.getUserList({ userId: ownerIds, limit: ownerIds.length })
      for (const u of list.data) {
        const display =
          `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() ||
          u.emailAddresses?.[0]?.emailAddress ||
          u.id
        userMap.set(u.id, {
          display,
          email: u.emailAddresses?.[0]?.emailAddress ?? null,
          image: u.imageUrl ?? null,
        })
      }
    } catch (err) {
      console.error("[LOADER] games owner batch fetch failed", err)
    }
  }

  const rows: GameRow[] = games.map((g) => {
    const ownerId = g.owner_id ?? g.user_id
    const owner = userMap.get(ownerId)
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
      ownerDisplay: owner?.display ?? ownerId,
      ownerEmail: owner?.email ?? null,
      ownerImage: owner?.image ?? null,
    }
  })

  return { rows, total }
}
