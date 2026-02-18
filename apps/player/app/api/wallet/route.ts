/**
 * 统一钱包API
 * GET /api/wallet - 获取当前用户/组织钱包信息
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

export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    // Player service: always use userId (no organization support)
    const ownerId = userId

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
      isOrganization: false  // Player service: always personal wallet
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
