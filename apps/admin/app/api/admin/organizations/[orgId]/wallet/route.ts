/**
 * /api/admin/organizations/[orgId]/wallet
 *
 * GET - 获取组织钱包详情 + 交易记录
 * POST - 调整余额（recharge/deduct）
 */

import { type NextRequest, NextResponse } from "next/server"
import { createClerkClient } from "@clerk/backend"
import { requirePlatformRole } from "@playkit/auth/server"
import { getWallet, getTransactions, adjustBalance, ensureWallet, transactionToApiResponse, createAdminAction } from "@playkit/db"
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

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orgId: string }> }
) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { orgId } = await params
    const body = await request.json()
    const { action, amount, reason } = body

    if (!orgId) {
      return NextResponse.json(
        { error: "Organization ID is required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    if (!action || !["recharge", "deduct"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid action. Must be 'recharge' or 'deduct'", code: ERROR_CODES.INVALID_ACTION },
        { status: 400 }
      )
    }

    if (typeof amount !== "number" || amount <= 0) {
      return NextResponse.json(
        { error: "Amount must be a positive number", code: ERROR_CODES.INVALID_ACTION },
        { status: 400 }
      )
    }

    if (!reason || typeof reason !== "string") {
      return NextResponse.json(
        { error: "Reason is required", code: ERROR_CODES.MISSING_PARAMS },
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

    // 确保钱包存在
    await ensureWallet(orgId)

    // 计算调整金额（recharge 为正，deduct 为负）
    const adjustmentAmount = action === "recharge" ? amount : -amount

    // 调整余额
    const wallet = await adjustBalance(orgId, adjustmentAmount, reason, adminUserId)

    await createAdminAction(adminUserId, "org_wallet_adjust", "organization", orgId, {
      actorRole: adminRole,
      action,
      amount,
      reason,
      balanceAfter: wallet.balance_usd,
    })

    return NextResponse.json({
      success: true,
      wallet: {
        id: wallet.id,
        balance: wallet.balance_usd,
        maxOverdraft: wallet.max_overdraft_usd,
        isActive: wallet.is_active
      }
    })
  } catch (error) {
    console.error("[API] Error adjusting organization wallet:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED },
        { status: 403 }
      )
    }

    if (error instanceof Error && error.message === "Adjustment would result in negative balance") {
      return NextResponse.json(
        { error: "Adjustment would result in negative balance", code: ERROR_CODES.INVALID_ACTION },
        { status: 400 }
      )
    }

    await captureApiError(error, "/api/admin/organizations/[orgId]/wallet", "POST")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
