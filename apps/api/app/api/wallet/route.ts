/**
 * 统一钱包API
 * GET /api/wallet - 获取当前用户/组织钱包信息
 *
 * Query Parameters:
 *   - gameId (optional): 游戏ID，用于从游戏获取正确的 owner_id
 *     当传入 gameId 时，使用 game.owner_id 作为钱包所有者
 *     这支持从 SDK recharge 页面访问时获取正确的钱包
 */

import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import * as Sentry from "@sentry/nextjs"
import {
  ensureWallet,
  getWalletStats,
  walletToApiResponse
} from "@playkit/db"
import { isChineseRegion } from "@/lib/geo-utils"
import { getOwnerContext } from "@/utils/owner"
import { getGameById } from "@playkit/db"

export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    // 检查是否有 gameId 参数
    const { searchParams } = new URL(request.url)
    const gameId = searchParams.get('gameId')

    let ownerId: string
    let isOrganization: boolean

    if (gameId) {
      // 如果传入 gameId，通过游戏获取正确的 owner_id
      // 这支持从 SDK recharge 页面访问时获取正确的钱包
      const game = await getGameById(gameId)
      if (game?.owner_id) {
        ownerId = game.owner_id
        isOrganization = ownerId.startsWith('org_')
        console.log(`[WALLET API] Using owner_id from game ${gameId}: ${ownerId}`)
      } else {
        // 游戏不存在或没有 owner_id，回退到 Clerk org context
        const ownerContext = await getOwnerContext()
        ownerId = ownerContext.ownerId
        isOrganization = ownerContext.isOrganization
        console.log(`[WALLET API] Game ${gameId} not found, falling back to Clerk context: ${ownerId}`)
      }
    } else {
      // 没有 gameId，使用 Clerk org context（原有逻辑）
      const ownerContext = await getOwnerContext()
      ownerId = ownerContext.ownerId
      isOrganization = ownerContext.isOrganization
    }

    // 获取或创建钱包
    const wallet = await ensureWallet(ownerId)

    // 检测是否需要显示人民币预估值
    const showCnyEstimate = await isChineseRegion(request)

    // 获取统计信息
    const stats = await getWalletStats(ownerId)

    // 转换为API响应格式（使用字符串金额）
    const walletResponse = walletToApiResponse(wallet, showCnyEstimate)

    return NextResponse.json({
      success: true,
      wallet: walletResponse,
      stats: {
        transactionCount: stats.transactionCount,
        lastTransactionAt: stats.lastTransaction?.created_at || null
      },
      showCnyEstimate,
      isOrganization  // 是否为组织钱包
    })
  } catch (error) {
    console.error("[WALLET API] Error fetching wallet:", error)
    Sentry.captureException(error, {
      tags: { api: 'wallet', method: 'GET' }
    })

    return NextResponse.json(
      { error: "Failed to fetch wallet" },
      { status: 500 }
    )
  }
}
