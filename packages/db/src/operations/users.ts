/**
 * 用户管理模块
 *
 * 管理统一用户表，从钱包迁移和 Clerk webhook 双重来源创建用户记录
 */

import { eq, inArray, isNull, sql as drizzleSql, count } from "drizzle-orm"
import { db } from "../drizzle"
import { users, unified_wallet } from "../schema/schema"

// 用户表类型定义
export interface User {
  clerk_user_id: string
  preferred_engine: string | null  // 影响 SDK 下载中心排序
  source: string | null
  created_at: string
  updated_at: string
}

export interface UserPreferences {
  preferred_engine?: string | null
}

/**
 * 从迁移创建用户记录
 * 仅存储 clerk_user_id，功能属性留空等待问卷填充
 */
export async function createUserFromMigration(userId: string): Promise<User | null> {
  const result = await db
    .insert(users)
    .values({
      clerk_user_id: userId,
      source: 'migration',
    })
    .onConflictDoNothing()
    .returning()

  return result[0] as User || null
}

/**
 * 批量从迁移创建用户记录
 * 用于系统迁移时批量创建用户
 */
export async function createUsersFromMigration(userIds: string[]): Promise<{ created: number; skipped: number }> {
  if (userIds.length === 0) {
    return { created: 0, skipped: 0 }
  }

  // 先查询已存在的用户
  const existingUsers = await db
    .select({ clerk_user_id: users.clerk_user_id })
    .from(users)
    .where(inArray(users.clerk_user_id, userIds))

  const existingIds = new Set(existingUsers.map(u => u.clerk_user_id))

  // 过滤出需要创建的新用户
  const newUserIds = userIds.filter(id => !existingIds.has(id))

  if (newUserIds.length === 0) {
    return { created: 0, skipped: userIds.length }
  }

  // 批量插入新用户
  for (const id of newUserIds) {
    await db
      .insert(users)
      .values({
        clerk_user_id: id,
        source: 'migration',
      })
      .onConflictDoNothing()
  }

  return { created: newUserIds.length, skipped: userIds.length - newUserIds.length }
}

/**
 * 确保用户存在（从 webhook 调用）
 * 如果用户不存在则创建，如果存在则返回现有记录
 */
export async function ensureUser(userId: string): Promise<User> {
  const result = await db
    .insert(users)
    .values({
      clerk_user_id: userId,
      source: 'webhook',
    })
    .onConflictDoUpdate({
      target: users.clerk_user_id,
      set: {
        updated_at: drizzleSql`CURRENT_TIMESTAMP`,
      },
    })
    .returning()

  return result[0] as User
}

/**
 * Upsert a user's identity mirrored from Clerk (email/name/phone). Role is owned
 * by `syncUserRole`; this only touches identity columns, so calling both for a
 * user.created/updated webhook is safe in either order. `undefined` fields are
 * left untouched on update; pass `null` to clear.
 */
export async function upsertUserIdentity(input: {
  clerkUserId: string
  email?: string | null
  name?: string | null
  phone?: string | null
  source?: string
}): Promise<void> {
  const set: Record<string, unknown> = {
    last_synced_at: drizzleSql`NOW()`,
    updated_at: drizzleSql`NOW()`,
  }
  if (input.email !== undefined) set.email = input.email
  if (input.name !== undefined) set.name = input.name
  if (input.phone !== undefined) set.phone = input.phone

  await db
    .insert(users)
    .values({
      clerk_user_id: input.clerkUserId,
      email: input.email ?? null,
      name: input.name ?? null,
      phone: input.phone ?? null,
      source: input.source ?? 'webhook',
      last_synced_at: drizzleSql`NOW()`,
      updated_at: drizzleSql`NOW()`,
    })
    .onConflictDoUpdate({ target: users.clerk_user_id, set })
}

/**
 * Remove a user's local mirror rows when Clerk deletes the user (user.deleted).
 * Clears the `users` row and their `organization_members` rows. Does NOT touch
 * financial data (wallet) or owner-scoped BYOK keys — those are deliberate,
 * separate decisions, not auto-purged on a webhook.
 */
export async function deleteUserMirror(clerkUserId: string): Promise<void> {
  const { organization_members } = await import("../schema/schema")
  await db.delete(organization_members).where(eq(organization_members.clerk_user_id, clerkUserId))
  await db.delete(users).where(eq(users.clerk_user_id, clerkUserId))
}

/**
 * 根据 Clerk ID 获取用户
 */
export async function getUserByClerkId(userId: string): Promise<User | null> {
  const result = await db
    .select()
    .from(users)
    .where(eq(users.clerk_user_id, userId))
    .limit(1)

  return (result[0] as User) || null
}

/**
 * 更新用户功能性偏好
 * 通常在问卷完成后或偏好设置中调用
 */
export async function updateUserPreferences(
  userId: string,
  preferences: UserPreferences
): Promise<User | null> {
  const updateData: any = {
    updated_at: drizzleSql`CURRENT_TIMESTAMP`,
  }

  // Only update preferred_engine if it's explicitly provided (not undefined)
  if (preferences.preferred_engine !== undefined) {
    updateData.preferred_engine = preferences.preferred_engine
  }

  const result = await db
    .update(users)
    .set(updateData)
    .where(eq(users.clerk_user_id, userId))
    .returning()

  return (result[0] as User) || null
}

/**
 * 直接设置用户偏好引擎
 * 用于偏好设置页面直接修改
 */
export async function setUserPreferredEngine(
  userId: string,
  engine: string
): Promise<User | null> {
  const result = await db
    .update(users)
    .set({
      preferred_engine: engine,
      updated_at: drizzleSql`CURRENT_TIMESTAMP`,
    })
    .where(eq(users.clerk_user_id, userId))
    .returning()

  return (result[0] as User) || null
}

/**
 * 获取用户偏好引擎
 */
export async function getUserPreferredEngine(userId: string): Promise<string | null> {
  const result = await db
    .select({ preferred_engine: users.preferred_engine })
    .from(users)
    .where(eq(users.clerk_user_id, userId))
    .limit(1)

  return result[0]?.preferred_engine || null
}

/**
 * 检查用户是否存在
 */
export async function userExists(userId: string): Promise<boolean> {
  const result = await db
    .select({ exists: drizzleSql`1` })
    .from(users)
    .where(eq(users.clerk_user_id, userId))
    .limit(1)

  return result.length > 0
}

/**
 * 获取用户统计信息
 */
export async function getUserStats(): Promise<{
  total: number
  fromMigration: number
  fromWebhook: number
  withPreferences: number
}> {
  const result = await db.execute<{
    total: string
    from_migration: string
    from_webhook: string
    with_preferences: string
  }>(drizzleSql`
    SELECT
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE source = 'migration') as from_migration,
      COUNT(*) FILTER (WHERE source = 'webhook') as from_webhook,
      COUNT(*) FILTER (WHERE preferred_engine IS NOT NULL) as with_preferences
    FROM users
  `)

  const stats = result.rows[0]
  return {
    total: Number(stats?.total) || 0,
    fromMigration: Number(stats?.from_migration) || 0,
    fromWebhook: Number(stats?.from_webhook) || 0,
    withPreferences: Number(stats?.with_preferences) || 0,
  }
}

/**
 * 获取所有钱包用户 ID
 * 迁移完成后只查询 unified_wallet 表
 */
export async function getAllWalletUserIds(): Promise<string[]> {
  const result = await db
    .select({ user_id: unified_wallet.user_id })
    .from(unified_wallet)
    .orderBy(unified_wallet.user_id)

  return result.map(u => u.user_id)
}

/**
 * 获取尚未创建用户记录的钱包用户 ID
 * 迁移完成后只查询 unified_wallet 表
 */
export async function getPendingUserIds(): Promise<string[]> {
  const result = await db
    .select({ user_id: unified_wallet.user_id })
    .from(unified_wallet)
    .leftJoin(users, eq(unified_wallet.user_id, users.clerk_user_id))
    .where(isNull(users.clerk_user_id))
    .orderBy(unified_wallet.user_id)

  return result.map(u => u.user_id)
}
