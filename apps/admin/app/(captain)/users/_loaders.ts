import "server-only"
import { createClerkClient } from "@clerk/nextjs/server"
import { ROLE_HIERARCHY, type Roles } from "@playkit/auth"
import { getWallet } from "@playkit/db"
import type {
  UserDetail,
  UserListResult,
  UserListRow,
  WalletSnapshot,
} from "./_types"

const clerk = () =>
  createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })

export async function listUsers(
  viewerRole: Roles,
  params: {
    page: number
    pageSize: number
    search: string
  },
): Promise<UserListResult> {
  const { page, pageSize, search } = params
  const cc = clerk()
  const offset = (Math.max(1, page) - 1) * pageSize

  const list = await cc.users.getUserList({
    limit: pageSize,
    offset,
    query: search || undefined,
    orderBy: "-created_at",
  })

  const rows: UserListRow[] = list.data
    .map((u) => ({
      id: u.id,
      email: u.emailAddresses?.[0]?.emailAddress ?? null,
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
    }))
    .filter(
      (row) => ROLE_HIERARCHY[row.role] < ROLE_HIERARCHY[viewerRole],
    )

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
