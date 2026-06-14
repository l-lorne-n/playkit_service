/**
 * 组织相关数据库函数
 * 用于管理员后台的组织管理模块
 */

import { db } from "../drizzle"
import { games, unified_wallet, organizations, organization_members } from "../schema/schema"
import { eq, and, isNull, count, sql as drizzleSql } from "drizzle-orm"
import { getWallet } from "./unified-wallet"

// ============================================
// 类型定义
// ============================================

export interface WalletSummary {
  ownerId: string
  balance: number
  maxOverdraft: number
  isActive: boolean
}

export interface OwnerSummary {
  ownerId: string
  walletBalance: number
  maxOverdraft: number
  gamesCount: number
  isWalletActive: boolean
}

// ============================================
// 核心功能函数
// ============================================

/**
 * 获取 owner 的游戏数量
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 */
export async function getGamesCountByOwner(ownerId: string): Promise<number> {
  const [result] = await db
    .select({ count: count() })
    .from(games)
    .where(and(
      eq(games.owner_id, ownerId),
      isNull(games.deleted_at)
    ))

  return Number(result?.count || 0)
}

/**
 * 获取 owner 的钱包摘要
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 */
export async function getOwnerWalletSummary(ownerId: string): Promise<WalletSummary | null> {
  const wallet = await getWallet(ownerId)

  if (!wallet) {
    return null
  }

  return {
    ownerId,
    balance: wallet.balance_usd,
    maxOverdraft: wallet.max_overdraft_usd,
    isActive: wallet.is_active
  }
}

/**
 * 获取 owner 的完整摘要（钱包 + 游戏数）
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 */
export async function getOwnerFullSummary(ownerId: string): Promise<OwnerSummary> {
  const [walletSummary, gamesCount] = await Promise.all([
    getOwnerWalletSummary(ownerId),
    getGamesCountByOwner(ownerId)
  ])

  return {
    ownerId,
    walletBalance: walletSummary?.balance || 0,
    maxOverdraft: walletSummary?.maxOverdraft || 10,
    gamesCount,
    isWalletActive: walletSummary?.isActive ?? true
  }
}

/**
 * 批量获取多个 owner 的摘要
 * @param ownerIds - Array of owner IDs
 */
export async function getOwnerSummariesBatch(ownerIds: string[]): Promise<Map<string, OwnerSummary>> {
  const summaries = await Promise.all(
    ownerIds.map(ownerId => getOwnerFullSummary(ownerId))
  )

  const map = new Map<string, OwnerSummary>()
  for (const summary of summaries) {
    map.set(summary.ownerId, summary)
  }

  return map
}

// ============================================
// Clerk org mirror (organizations + organization_members)
// Synced from Clerk via the webhook + one-time backfill. Gives org_xxx owners a
// local record (name/slug/members) for org-level features like BYOK.
// ============================================

/** Clerk's admin role token. Admin members may manage org-level settings (e.g. BYOK keys). */
export const ORG_ADMIN_ROLE = "org:admin"

export interface UpsertOrganizationInput {
  clerkOrgId: string
  name?: string | null
  slug?: string | null
  imageUrl?: string | null
  createdBy?: string | null
}

export async function upsertOrganization(input: UpsertOrganizationInput): Promise<void> {
  const set: Record<string, unknown> = {
    last_synced_at: drizzleSql`NOW()`,
    updated_at: drizzleSql`NOW()`,
  }
  if (input.name !== undefined) set.name = input.name
  if (input.slug !== undefined) set.slug = input.slug
  if (input.imageUrl !== undefined) set.image_url = input.imageUrl
  if (input.createdBy !== undefined) set.created_by = input.createdBy

  await db
    .insert(organizations)
    .values({
      clerk_org_id: input.clerkOrgId,
      name: input.name ?? null,
      slug: input.slug ?? null,
      image_url: input.imageUrl ?? null,
      created_by: input.createdBy ?? null,
      last_synced_at: drizzleSql`NOW()`,
      updated_at: drizzleSql`NOW()`,
    })
    .onConflictDoUpdate({ target: organizations.clerk_org_id, set })
}

/** Hard-delete an org and all of its membership rows (no FK; delete both). */
export async function deleteOrganization(clerkOrgId: string): Promise<void> {
  await db.delete(organization_members).where(eq(organization_members.clerk_org_id, clerkOrgId))
  await db.delete(organizations).where(eq(organizations.clerk_org_id, clerkOrgId))
}

export async function getOrganization(clerkOrgId: string) {
  const rows = await db
    .select()
    .from(organizations)
    .where(eq(organizations.clerk_org_id, clerkOrgId))
    .limit(1)
  return rows[0] ?? null
}

export interface UpsertOrgMembershipInput {
  clerkOrgId: string
  clerkUserId: string
  role?: string | null
}

export async function upsertOrgMembership(input: UpsertOrgMembershipInput): Promise<void> {
  await db
    .insert(organization_members)
    .values({
      clerk_org_id: input.clerkOrgId,
      clerk_user_id: input.clerkUserId,
      role: input.role ?? null,
      last_synced_at: drizzleSql`NOW()`,
      updated_at: drizzleSql`NOW()`,
    })
    .onConflictDoUpdate({
      target: [organization_members.clerk_org_id, organization_members.clerk_user_id],
      set: {
        role: input.role ?? null,
        last_synced_at: drizzleSql`NOW()`,
        updated_at: drizzleSql`NOW()`,
      },
    })
}

export async function removeOrgMembership(clerkOrgId: string, clerkUserId: string): Promise<void> {
  await db
    .delete(organization_members)
    .where(
      and(
        eq(organization_members.clerk_org_id, clerkOrgId),
        eq(organization_members.clerk_user_id, clerkUserId),
      ),
    )
}

/** A user's org memberships (which orgs they belong to). */
export async function getUserOrgMemberships(clerkUserId: string) {
  return db
    .select()
    .from(organization_members)
    .where(eq(organization_members.clerk_user_id, clerkUserId))
}

/**
 * Can this user manage org-level settings (e.g. BYOK keys)? True if they are an
 * admin member of the org. The org owner is an org:admin membership in Clerk, so
 * this covers owner + admins.
 */
export async function isOrgAdmin(clerkOrgId: string, clerkUserId: string): Promise<boolean> {
  const rows = await db
    .select({ role: organization_members.role })
    .from(organization_members)
    .where(
      and(
        eq(organization_members.clerk_org_id, clerkOrgId),
        eq(organization_members.clerk_user_id, clerkUserId),
      ),
    )
    .limit(1)
  return rows[0]?.role === ORG_ADMIN_ROLE
}
