/**
 * 钱包交易记录API
 * GET /api/wallet/transactions - 获取交易记录
 */

import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import * as Sentry from "@sentry/nextjs"
import {
  getTransactions,
  transactionToApiResponse,
  type TransactionType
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

    // 解析查询参数
    const searchParams = request.nextUrl.searchParams
    const type = searchParams.get('type') as TransactionType | null
    const gameId = searchParams.get('gameId')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
    const offset = parseInt(searchParams.get('offset') || '0')

    // 获取交易记录
    const transactions = await getTransactions(userId, {
      type: type || undefined,
      gameId: gameId || undefined,
      limit,
      offset
    })

    // 检测是否需要显示人民币预估值
    const showCnyEstimate = isChineseRegion(request)

    // 转换为API响应格式
    const transactionsResponse = transactions.map(tx => transactionToApiResponse(tx))

    return NextResponse.json({
      success: true,
      transactions: transactionsResponse,
      pagination: {
        limit,
        offset,
        count: transactions.length,
        hasMore: transactions.length === limit
      },
      showCnyEstimate
    })
  } catch (error) {
    console.error("[WALLET API] Error fetching transactions:", error)
    Sentry.captureException(error, {
      tags: { api: 'wallet/transactions', method: 'GET' }
    })

    return NextResponse.json(
      { error: "Failed to fetch transactions" },
      { status: 500 }
    )
  }
}
