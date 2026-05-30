import { type NextRequest, NextResponse } from "next/server"
import { getTransactions, transactionToApiResponse, type TransactionType } from "@playkit/db"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { captureApiError } from "@playkit/common/sentry"

/**
 * GET /api/wallet/transactions
 * Get paginated wallet transactions
 */
export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])

    const { ownerId } = await getOwnerContext()

    const { searchParams } = new URL(request.url)
    const limit = Math.min(parseInt(searchParams.get("limit") || "25", 10) || 25, 100)
    const offset = parseInt(searchParams.get("offset") || "0", 10) || 0
    const type = searchParams.get("type")
    const gameId = searchParams.get("gameId")

    const transactions = await getTransactions(ownerId, {
      type: type && type !== "all" ? (type as TransactionType) : undefined,
      gameId: gameId || undefined,
      limit,
      offset,
    })

    return NextResponse.json({
      transactions: transactions.map(transactionToApiResponse),
      pagination: {
        limit,
        offset,
        hasMore: transactions.length === limit,
      },
    })
  } catch (error) {
    console.error("[WALLET API] Error fetching transactions:", error)
    if (error instanceof Error) {
      if (error.message === "Unauthorized") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      }
      if (error.message === "Insufficient permissions") {
        return NextResponse.json(
          { error: "Insufficient permissions" },
          { status: 403 }
        )
      }
    }
    await captureApiError(error, "/api/wallet/transactions", "GET")
    return NextResponse.json(
      { error: "Failed to fetch transactions" },
      { status: 500 }
    )
  }
}
