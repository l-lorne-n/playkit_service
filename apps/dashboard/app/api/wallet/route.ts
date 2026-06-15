import { type NextRequest, NextResponse } from "next/server"
import {
  ensureWallet,
  getWalletStats,
  walletToApiResponse,
  isGameOwner,
} from "@playkit/db"
import { requirePlatformRole } from "@/utils/roles"
import { requireWalletScope } from "@/utils/wallet-scope"
import { isChineseRegion } from "@/lib/geo-utils"
import { captureApiError } from "@playkit/common/sentry"
import { authErrorResponse } from "@/utils/access"

/**
 * GET /api/wallet
 * Get wallet info for current user/organization
 */
export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const gameId = searchParams.get("gameId")

    // Always scope the wallet to the CALLER's owner (org id in org context, else
    // personal). Never adopt an arbitrary game's owner_id from the query — that
    // let any developer read another tenant's wallet (cross-tenant IDOR). When a
    // gameId is supplied we only validate the caller owns it.
    const scope = await requireWalletScope("wallet:read")
    if (!scope.ok) {
      return NextResponse.json({ error: scope.message }, { status: scope.status })
    }

    const ownerId = scope.ctx.ownerId
    const isOrganization = scope.ctx.isOrganization

    if (gameId && !(await isGameOwner(gameId, ownerId))) {
      return NextResponse.json(
        { error: "Game not found or access denied" },
        { status: 404 },
      )
    }

    const wallet = await ensureWallet(ownerId)
    const showCnyEstimate = isChineseRegion(request)
    const stats = await getWalletStats(ownerId)
    const walletResponse = walletToApiResponse(wallet, showCnyEstimate)

    return NextResponse.json({
      success: true,
      wallet: walletResponse,
      stats: {
        transactionCount: stats.transactionCount,
        lastTransactionAt: stats.lastTransaction?.created_at || null,
      },
      showCnyEstimate,
      isOrganization,
    })
  } catch (error) {
    console.error("[WALLET API] Error fetching wallet:", error)
    const authResp = authErrorResponse(error)
    if (authResp) return authResp
    await captureApiError(error, "/api/wallet", "GET")
    return NextResponse.json(
      { error: "Failed to fetch wallet" },
      { status: 500 }
    )
  }
}
