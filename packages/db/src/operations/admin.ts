// 管理员操作相关功能
import { eq, and, desc, sql, or, lt, count, sum, inArray, ne, notInArray } from "drizzle-orm"
import { db } from "../drizzle"
import {
  admin_actions,
  users,
  games,
  gift_codes,
  credit_transactions,
} from "../schema/schema"
import { AdminAction, AdminStats } from "../types"
import { getLogsCount } from "./logs"

/**
 * 历史污染：P0 审计整治之前，这些「玩家事件」与「系统事件」被误写进 admin_actions。
 * 它们不是后台员工操作，因此从员工操作审计视图中排除（连同 actor='system' 的系统写入）。
 * 历史数据可用 sql/archive-legacy-admin-actions.sql 归档清出。
 */
export const LEGACY_NON_STAFF_ACTION_TYPES = [
  // 玩家事件（钱包账本已单独记录于 unified_transactions）
  "wallet_gift_code_redeem",
  "wallet_developer_gift_claim",
  "wallet_recharge_checkout",
  // 系统/角色同步事件
  "user_signup_with_role",
  "user_role_updated_via_clerk",
  "member_left_org_tokens_revoked",
  "upgrade_role",
] as const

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
    // 默认只返回真正的后台员工操作：排除历史污染的玩家/系统事件与 system actor。
    const conditions = [
      notInArray(admin_actions.action_type, [...LEGACY_NON_STAFF_ACTION_TYPES]),
      ne(admin_actions.admin_user_id, "system"),
    ]
    if (adminUserId) conditions.push(eq(admin_actions.admin_user_id, adminUserId))
    if (actionType) conditions.push(eq(admin_actions.action_type, actionType))
    if (targetType) conditions.push(eq(admin_actions.target_type, targetType))

    const result = await db
      .select()
      .from(admin_actions)
      .where(and(...conditions))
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
          user_id: users.clerk_user_id,
          role: users.role,
        })
        .from(users)
        .where(sql`${users.role} IS NOT NULL`)

      const visibleUsers = allUsersResult.filter((user) => {
        const userLevel = roleHierarchy[user.role || ""] || 0
        return userLevel < adminLevel
      })

      totalUsers = visibleUsers.length
    } else {
      // 如果没有提供请求用户角色，返回所有用户（向后兼容）
      const totalUsersResult = await db
        .select({ count: sql<number>`COUNT(DISTINCT ${users.clerk_user_id})` })
        .from(users)
        .where(sql`${users.role} IS NOT NULL`)

      totalUsers = Number(totalUsersResult[0]?.count || 0)
    }

    // 获取活跃游戏数（未被暂停的游戏）
    const activeGamesResult = await db
      .select({ count: count() })
      .from(games)
      .where(eq(games.is_suspended, false))

    const activeGames = Number(activeGamesResult[0]?.count || 0)

    // 请求日志计数来自 ClickHouse（未配置时安全地返回 0）。
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    const [totalApiCalls, monthlyApiCalls] = await Promise.all([
      getLogsCount({}),
      getLogsCount({ since: thirtyDaysAgo }),
    ])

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

