/**
 * 统一钱包管理 API - 获取用户钱包信息
 *
 * 替代旧的:
 * - /api/admin/users/credits/[userId]
 * - /api/admin/developer-account/[userId]
 *
 * 新增功能:
 * - 支持获取专属余额明细 (exclusive balance breakdown)
 * - 区分通用余额和游戏专属余额
 */

import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { ensureWallet, getWallet, getTransactions } from "@playkit/db"
import { getWalletBalanceBreakdown, getAllExclusiveBalances } from "@playkit/db"
import { getGameById } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

/**
 * GET /api/admin/wallet/[userId]
 * 获取用户钱包信息
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const { userId: adminUserId } = await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { userId } = await params

    if (!userId) {
      return NextResponse.json(
        { error: "用户ID是必需的", code: ERROR_CODES.USER_ID_REQUIRED },
        { status: 400 }
      )
    }

    // 获取钱包信息（如果不存在则创建）
    const wallet = await ensureWallet(userId)

    // 获取最近交易记录
    const { searchParams } = new URL(request.url)
    const includeTransactions = searchParams.get("includeTransactions") === "true"
    const includeBreakdown = searchParams.get("includeBreakdown") === "true"
    const transactionLimit = parseInt(searchParams.get("transactionLimit") || "10")

    let recentTransactions = null
    if (includeTransactions) {
      recentTransactions = await getTransactions(userId, { limit: transactionLimit })
    }

    // 获取余额明细（专属余额 + 通用余额）
    let balanceBreakdown = null
    if (includeBreakdown) {
      try {
        const breakdown = await getWalletBalanceBreakdown(wallet.id)

        // 获取每个游戏的名称
        const exclusiveWithNames = await Promise.all(
          breakdown.exclusiveBalances.map(async (e) => {
            const game = await getGameById(e.gameId)
            return {
              gameId: e.gameId,
              gameName: game?.name || "Unknown Game",
              balance: e.balance,
            }
          })
        )

        balanceBreakdown = {
          totalBalance: breakdown.totalBalance,
          generalBalance: breakdown.generalBalance,
          totalExclusive: breakdown.totalExclusive,
          exclusiveBalances: exclusiveWithNames,
        }
      } catch (error) {
        console.error("[API] Error fetching balance breakdown:", error)
        // 不阻止主要响应，只是不包含breakdown
      }
    }

    return NextResponse.json({
      wallet: {
        id: wallet.id,
        userId: wallet.user_id,
        balanceUsd: wallet.balance_usd,
        totalRechargedUsd: wallet.total_recharged_usd,
        totalConsumedUsd: wallet.total_consumed_usd,
        isActive: wallet.is_active,
        migratedFromDeveloperCny: wallet.migrated_from_developer_cny,
        migratedFromPlayerCredits: wallet.migrated_from_player_credits,
        migrationTimestamp: wallet.migration_timestamp,
        lastDailyRefresh: wallet.last_daily_refresh,
        createdAt: wallet.created_at,
        updatedAt: wallet.updated_at,
      },
      balanceBreakdown,
      recentTransactions,
    })
  } catch (error) {
    console.error("[API] Error fetching wallet:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/wallet/[userId]", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

