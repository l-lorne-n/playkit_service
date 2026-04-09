// 角色管理相关功能
import { db } from "../drizzle"
import { users } from "../schema/schema"
import { eq, isNotNull, desc, sql as drizzleSql } from "drizzle-orm"

// ==================== User Role Functions ====================
// These functions manage the role column on the users table
// ⚠️ Note: Role is synced from Clerk publicMetadata
// Use /api/admin/users/role API to update user roles

export async function syncUserRole(userId: string, role: string): Promise<void> {
  await db
    .insert(users)
    .values({
      clerk_user_id: userId,
      role: role === "player" ? null : role,
      source: "webhook",
      last_synced_at: drizzleSql`NOW()`,
      updated_at: drizzleSql`NOW()`,
    })
    .onConflictDoUpdate({
      target: users.clerk_user_id,
      set: {
        role: role === "player" ? null : role,
        last_synced_at: drizzleSql`NOW()`,
        updated_at: drizzleSql`NOW()`,
      },
    })
  console.log(`[ROLE] Synced user ${userId} with role: ${role}`)
}

export async function getUsersByRole(role: string): Promise<string[]> {
  const result = await db
    .select({ clerk_user_id: users.clerk_user_id })
    .from(users)
    .where(eq(users.role, role))
    .orderBy(desc(users.updated_at))

  return result.map(row => row.clerk_user_id)
}

export async function getAllRoleUsers(): Promise<Record<string, string[]>> {
  const result = await db.execute<{ role: string; user_ids: string[] }>(drizzleSql`
    SELECT role, array_agg(clerk_user_id ORDER BY updated_at DESC) as user_ids
    FROM users
    WHERE role IS NOT NULL
    GROUP BY role
  `)

  const roleMap: Record<string, string[]> = {}
  result.rows.forEach((row: any) => {
    roleMap[row.role] = row.user_ids
  })

  return roleMap
}

export async function getRoleStats(): Promise<Array<{role: string, count: number, last_sync: string}>> {
  const result = await db.execute<{ role: string; count: number; last_sync: string }>(drizzleSql`
    SELECT
      role,
      COUNT(*) as count,
      MAX(last_synced_at) as last_sync
    FROM users
    WHERE role IS NOT NULL
    GROUP BY role
    ORDER BY count DESC
  `)
  return result.rows as Array<{role: string, count: number, last_sync: string}>
}

export async function getAllUsersWithRoles(): Promise<Array<{user_id: string, role: string | null}>> {
  const result = await db
    .select({
      user_id: users.clerk_user_id,
      role: users.role,
    })
    .from(users)
    .orderBy(desc(users.updated_at))

  return result as Array<{user_id: string, role: string | null}>
}
