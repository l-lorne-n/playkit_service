import "server-only"
import { createClerkClient } from "@clerk/nextjs/server"
import { ROLE_HIERARCHY, type Roles } from "@playkit/auth"
import { getWallet, getUsersByRole, getGamesByOwner } from "@playkit/db"
import type {
  UserDetail,
  UserListResult,
  UserListRow,
  UserGameRow,
  WalletSnapshot,
} from "./_types"

const clerk = () =>
  createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })

type ClerkUser = Awaited<
  ReturnType<ReturnType<typeof clerk>["users"]["getUserList"]>
>["data"][number]

function toRow(u: ClerkUser): UserListRow {
  return {
    id: u.id,
    email: u.emailAddresses?.[0]?.emailAddress ?? null,
    fullName:
      `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() ||
      u.emailAddresses?.[0]?.emailAddress ||
      u.id,
    imageUrl: u.imageUrl ?? null,
    role: (u.publicMetadata?.role ?? "player") as Roles,
    createdAt: u.createdAt,
    lastSignInAt: u.lastSignInAt ?? null,
    emailVerified: u.emailAddresses?.[0]?.verification?.status === "verified",
    banned: Boolean(u.banned),
  }
}

export async function listUsers(
  viewerRole: Roles,
  params: {
    page: number
    pageSize: number
    search: string
    role?: string
  },
): Promise<UserListResult> {
  const { page, pageSize, search, role } = params
  const cc = clerk()
  const offset = (Math.max(1, page) - 1) * pageSize

  // 按角色筛选：用 DB users 表（有 role 索引）取该角色的全部 clerk id，分页后再回 Clerk 取详情。
  // Clerk 的 getUserList 不支持按 publicMetadata.role 服务端过滤，所以走 DB。
  if (role && role !== "all") {
    if (ROLE_HIERARCHY[role as Roles] >= ROLE_HIERARCHY[viewerRole]) {
      return { rows: [], total: 0 }
    }
    const allIds = await getUsersByRole(role)
    const total = allIds.length
    const pageIds = allIds.slice(offset, offset + pageSize)
    if (pageIds.length === 0) return { rows: [], total }

    const list = await cc.users.getUserList({
      userId: pageIds,
      limit: pageIds.length,
    })
    const byId = new Map(list.data.map((u) => [u.id, u]))
    const rows = pageIds
      .map((id) => byId.get(id))
      .filter((u): u is ClerkUser => Boolean(u))
      .map(toRow)
      // 仅显示 Clerk 角色与筛选一致的（容忍 DB/Clerk 同步漂移）
      .filter((row) => row.role === role)
    return { rows, total }
  }

  const list = await cc.users.getUserList({
    limit: pageSize,
    offset,
    query: search || undefined,
    orderBy: "-created_at",
  })

  const rows: UserListRow[] = list.data
    .map(toRow)
    .filter((row) => ROLE_HIERARCHY[row.role] < ROLE_HIERARCHY[viewerRole])

  return { rows, total: list.totalCount ?? rows.length }
}

export async function getUserDetail(
  userId: string,
): Promise<UserDetail | null> {
  try {
    const u = await clerk().users.getUser(userId)
    return {
      id: u.id,
      email: u.emailAddresses?.[0]?.emailAddress ?? null,
      phoneNumber: u.phoneNumbers?.[0]?.phoneNumber ?? null,
      firstName: u.firstName ?? null,
      lastName: u.lastName ?? null,
      fullName:
        `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() ||
        u.emailAddresses?.[0]?.emailAddress ||
        u.id,
      imageUrl: u.imageUrl ?? null,
      role: ((u.publicMetadata?.role ?? "player") as Roles),
      createdAt: u.createdAt,
      lastSignInAt: u.lastSignInAt ?? null,
      emailVerified:
        u.emailAddresses?.[0]?.verification?.status === "verified",
      banned: Boolean(u.banned),
    }
  } catch {
    return null
  }
}

export async function getUserGames(userId: string): Promise<UserGameRow[]> {
  try {
    const games = await getGamesByOwner(userId)
    return games.map((g) => ({
      id: g.id,
      name: g.name,
      isSuspended: Boolean(g.is_suspended),
      isHosted: Boolean(g.is_hosted),
      createdAt: g.created_at ?? null,
    }))
  } catch (err) {
    console.error("[LOADER] getUserGames failed", err)
    return []
  }
}

export async function getUserWallet(userId: string): Promise<WalletSnapshot> {
  try {
    const wallet = await getWallet(userId)
    if (!wallet) return null
    return {
      balanceUsd: wallet.balance_usd,
      totalRechargedUsd: wallet.total_recharged_usd,
      totalConsumedUsd: wallet.total_consumed_usd,
      isActive: wallet.is_active,
    }
  } catch {
    return null
  }
}
