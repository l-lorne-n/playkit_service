// 角色管理相关功能
import { db } from "../drizzle"
import { role_lookup_cache } from "../schema/schema"
import { eq, isNotNull, desc, sql as drizzleSql } from "drizzle-orm"

// ==================== Role Lookup Cache Functions ====================
// These functions manage the role_lookup_cache table for fast role queries
// ⚠️ Note: This is a CACHE table synced from Clerk publicMetadata
// Use /api/admin/users/role API to update user roles

export async function syncUserRoleToCache(userId: string, role: string): Promise<void> {
  await db
    .insert(role_lookup_cache)
    .values({
      user_id: userId,
      role: role === "player" ? null : role,
      last_synced_at: drizzleSql`NOW()`,
      updated_at: drizzleSql`NOW()`,
    })
    .onConflictDoUpdate({
      target: role_lookup_cache.user_id,
      set: {
        role: role === "player" ? null : role,
        last_synced_at: drizzleSql`NOW()`,
        updated_at: drizzleSql`NOW()`,
      },
    })
  console.log(`[ROLE_CACHE] Synced user ${userId} with role: ${role}`)
}

export async function getUsersByRole(role: string): Promise<string[]> {
  const result = await db
    .select({ user_id: role_lookup_cache.user_id })
    .from(role_lookup_cache)
    .where(eq(role_lookup_cache.role, role))
    .orderBy(desc(role_lookup_cache.updated_at))

  return result.map(row => row.user_id)
}

export async function getAllRoleUsers(): Promise<Record<string, string[]>> {
  const result = await db.execute<{ role: string; user_ids: string[] }>(drizzleSql`
    SELECT role, array_agg(user_id ORDER BY updated_at DESC) as user_ids
    FROM role_lookup_cache
    WHERE role IS NOT NULL
    GROUP BY role
  `)

  const roleMap: Record<string, string[]> = {}
  result.forEach((row: any) => {
    roleMap[row.role] = row.user_ids
  })

  return roleMap
}

export async function getRoleCacheStats(): Promise<Array<{role: string, count: number, last_sync: string}>> {
  const result = await db.execute<{ role: string; count: number; last_sync: string }>(drizzleSql`
    SELECT
      role,
      COUNT(*) as count,
      MAX(last_synced_at) as last_sync
    FROM role_lookup_cache
    WHERE role IS NOT NULL
    GROUP BY role
    ORDER BY count DESC
  `)
  return result as Array<{role: string, count: number, last_sync: string}>
}

export async function getAllCachedUsers(): Promise<Array<{user_id: string, role: string | null}>> {
  const result = await db
    .select({
      user_id: role_lookup_cache.user_id,
      role: role_lookup_cache.role,
    })
    .from(role_lookup_cache)
    .orderBy(desc(role_lookup_cache.updated_at))

  return result as Array<{user_id: string, role: string | null}>
}
