// 管理员操作相关功能
import { eq, and, desc, sql, or, lt, count, sum, inArray } from "drizzle-orm"
import { db } from "../drizzle"
import {
  admin_actions,
  role_lookup_cache,
  games,
  gift_codes,
  credit_transactions,
} from "../schema/schema"
import { AdminAction, AdminStats } from "../types"

// Admin Actions functions
export async function createAdminAction(
  adminUserId: string,
  actionType: string,
  targetType: string,
  targetId: string,
  details?: any
): Promise<AdminAction> {
  const result = await db
    .insert(admin_actions)
    .values({
      admin_user_id: adminUserId,
      action_type: actionType,
      target_type: targetType,
      target_id: targetId,
      details: details ?? null,
    })
    .returning()

  return result[0] as AdminAction
}

export async function getAdminActions(filters: {
  adminUserId?: string
  actionType?: string
  targetType?: string
  limit?: number
  offset?: number
}): Promise<AdminAction[]> {
  const { adminUserId, actionType, targetType, limit = 50, offset = 0 } = filters

  console.log(`[DATABASE] getAdminActions called with:`, filters)

  try {
    // Build conditions array
    const conditions = []
    if (adminUserId) conditions.push(eq(admin_actions.admin_user_id, adminUserId))
    if (actionType) conditions.push(eq(admin_actions.action_type, actionType))
    if (targetType) conditions.push(eq(admin_actions.target_type, targetType))

    const result = await db
      .select()
      .from(admin_actions)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(admin_actions.created_at))
      .limit(limit)
      .offset(offset)

    return result as AdminAction[]
  } catch (error) {
    console.error("[DATABASE] Error in getAdminActions:", error)
    throw error
  }
}

export async function getAdminStats(requestingUserRole?: string): Promise<AdminStats> {
  try {
    let totalUsers = 0

    if (requestingUserRole) {
      // 根据请求用户的权限过滤统计数据
      const roleHierarchy: Record<string, number> = {
        player: 1,
        developer: 2,
        maintainer: 3,
        administrator: 4,
        super_admin: 5,
        creator: 6,
      }

      const adminLevel = roleHierarchy[requestingUserRole] || 0

      // 获取所有用户角色，并过滤掉权限等级 >= 当前管理员的用户
      const allUsersResult = await db
        .selectDistinct({
          user_id: role_lookup_cache.user_id,
          role: role_lookup_cache.role,
        })
        .from(role_lookup_cache)
        .where(sql`${role_lookup_cache.role} IS NOT NULL`)

      const visibleUsers = allUsersResult.filter((user) => {
        const userLevel = roleHierarchy[user.role || ""] || 0
        return userLevel < adminLevel
      })

      totalUsers = visibleUsers.length
    } else {
      // 如果没有提供请求用户角色，返回所有用户（向后兼容）
      const totalUsersResult = await db
        .select({ count: sql<number>`COUNT(DISTINCT ${role_lookup_cache.user_id})` })
        .from(role_lookup_cache)
        .where(sql`${role_lookup_cache.role} IS NOT NULL`)

      totalUsers = Number(totalUsersResult[0]?.count || 0)
    }

    // 获取活跃游戏数（未被暂停的游戏）
    const activeGamesResult = await db
      .select({ count: count() })
      .from(games)
      .where(eq(games.is_suspended, false))

    const activeGames = Number(activeGamesResult[0]?.count || 0)

    const totalApiCalls = 0

    // 获取可用的Gift Code数量
    const availableGiftCodesResult = await db
      .select({ count: count() })
      .from(gift_codes)
      .where(
        and(
          eq(gift_codes.is_active, true),
          sql`${gift_codes.current_uses} < ${gift_codes.max_uses}`,
          or(
            sql`${gift_codes.expires_at} IS NULL`,
            sql`${gift_codes.expires_at} > NOW()`
          )
        )
      )

    const availableGiftCodes = Number(availableGiftCodesResult[0]?.count || 0)

    // 获取总分发的积分数量
    const totalCreditsResult = await db
      .select({ total: sql<string>`COALESCE(SUM(${credit_transactions.amount}), 0)` })
      .from(credit_transactions)
      .where(
        inArray(credit_transactions.transaction_type, [
          "add",
          "gift_redeem",
          "monthly_refresh",
          "daily_refresh",
        ])
      )

    const totalCreditsDistributed = Number(totalCreditsResult[0]?.total || 0)

    // 获取本月API调用量
    const monthlyApiCalls = 0

    return {
      totalUsers,
      activeGames,
      totalApiCalls,
      availableGiftCodes,
      totalCreditsDistributed,
      monthlyApiCalls,
    }
  } catch (error) {
    console.error("[DATABASE] Error getting admin stats:", error)
    throw error
  }
}

// 邀请系统相关函数
export async function recordInvitationAction(
  adminUserId: string,
  action: "invitation_sent" | "invitation_revoked",
  invitationId: string,
  targetEmail: string,
  targetRole: string,
  metadata?: any
): Promise<void> {
  await createAdminAction(adminUserId, action, "invitation", invitationId, {
    targetEmail,
    targetRole,
    ...metadata,
  })
}

export async function getInvitationHistory(limit: number = 50): Promise<
  Array<{
    id: string
    admin_user_id: string
    action_type: string
    target_type: string
    target_id: string
    details: any
    created_at: string
  }>
> {
  const result = await db
    .select({
      id: admin_actions.id,
      admin_user_id: admin_actions.admin_user_id,
      action_type: admin_actions.action_type,
      target_type: admin_actions.target_type,
      target_id: admin_actions.target_id,
      details: admin_actions.details,
      created_at: admin_actions.created_at,
    })
    .from(admin_actions)
    .where(
      or(
        eq(admin_actions.target_type, "invitation"),
        inArray(admin_actions.action_type, [
          "user_signup_with_role",
          "invitation_sent",
          "invitation_revoked",
        ])
      )
    )
    .orderBy(desc(admin_actions.created_at))
    .limit(limit)

  return result as Array<{
    id: string
    admin_user_id: string
    action_type: string
    target_type: string
    target_id: string
    details: any
    created_at: string
  }>
}
