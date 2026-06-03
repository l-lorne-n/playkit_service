/**
 * /api/admin/organizations/[orgId]/wallet
 *
 * GET - 获取组织钱包详情 + 交易记录
 *
 * 余额调整（旧 POST）已迁移到 `adjustOrgWallet` server action
 * (app/(captain)/organizations/_actions.ts)，统一经 withAudit 记录审计。
 */

import { type NextRequest, NextResponse } from "next/server"
import { createClerkClient } from "@clerk/backend"
import { requirePlatformRole } from "@playkit/auth/server"
import { getTransactions, ensureWallet, transactionToApiResponse } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY!
})

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ orgId: string }> }
) {
  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { orgId } = await params
    const { searchParams } = new URL(request.url)
    const limit = parseInt(searchParams.get("limit") || "50")
    const offset = parseInt(searchParams.get("offset") || "0")

    if (!orgId) {
      return NextResponse.json(
        { error: "Organization ID is required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    // 验证组织存在
    try {
      await clerkClient.organizations.getOrganization({ organizationId: orgId })
    } catch (e) {
      return NextResponse.json(
        { error: "Organization not found", code: ERROR_CODES.GAME_NOT_FOUND },
        { status: 404 }
      )
    }

    // 获取钱包信息（如果不存在则创建）
    const wallet = await ensureWallet(orgId)

    // 获取交易记录
    const transactions = await getTransactions(orgId, { limit, offset })

    return NextResponse.json({
      wallet: {
        id: wallet.id,
        ownerId: wallet.owner_id,
        balance: wallet.balance_usd,
        maxOverdraft: wallet.max_overdraft_usd,
        totalRecharged: wallet.total_recharged_usd,
        totalConsumed: wallet.total_consumed_usd,
        isActive: wallet.is_active,
        createdAt: wallet.created_at,
        updatedAt: wallet.updated_at
      },
      transactions: transactions.map(transactionToApiResponse)
    })
  } catch (error) {
    console.error("[API] Error fetching organization wallet:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/organizations/[orgId]/wallet", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
