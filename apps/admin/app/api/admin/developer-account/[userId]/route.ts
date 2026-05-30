/**
 * @deprecated 此 API 已废弃，请使用 /api/admin/wallet/[userId]
 * 
 * 保留此文件以保持向后兼容，所有请求将被转发到新的统一钱包 API
 * 计划在下个主版本中删除
 */

import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { ensureWallet } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  // 记录废弃警告
  console.warn("[DEPRECATED] /api/admin/developer-account/[userId] is deprecated. Use /api/admin/wallet/[userId] instead.")

  try {
    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { userId } = await params

    // 使用新的统一钱包系统
    const wallet = await ensureWallet(userId)

    // 转换为旧的 DeveloperAccount 格式以保持兼容
    const account = {
      id: wallet.id,
      user_id: wallet.user_id,
      balance: wallet.balance_usd,
      total_recharged: wallet.total_recharged_usd,
      total_consumed: wallet.total_consumed_usd,
      is_active: wallet.is_active,
      created_at: wallet.created_at,
      updated_at: wallet.updated_at,
    }

    return NextResponse.json({ 
      account,
      // 添加废弃警告
      _deprecated: "This API is deprecated. Please use /api/admin/wallet/[userId] instead."
    }, { status: 200 })
  } catch (error) {
    console.error("Error fetching developer account:", error)

    if (error instanceof Error && (error.message.includes("Unauthorized") || error.message.includes("Unauthenticated"))) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED }, { status: 403 })
    }

    await captureApiError(error, "/api/admin/developer-account/[userId]", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
