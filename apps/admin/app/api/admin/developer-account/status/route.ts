/**
 * @deprecated 此 API 已废弃，请使用 /api/admin/wallet/status
 * 
 * 保留此文件以保持向后兼容，所有请求将被转发到新的统一钱包 API
 * 计划在下个主版本中删除
 */

import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { setWalletActive, ensureWallet, createAdminAction } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function POST(request: NextRequest) {
  // 记录废弃警告
  console.warn("[DEPRECATED] /api/admin/developer-account/status is deprecated. Use /api/admin/wallet/status instead.")

  try {
    const { userId: adminUserId } = await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { userId, isActive } = await request.json()

    if (!userId || typeof isActive !== 'boolean') {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.MISSING_PARAMS), code: ERROR_CODES.MISSING_PARAMS }, { status: 400 })
    }

    // 确保钱包存在
    await ensureWallet(userId)

    // 使用 setWalletActive 更新状态
    await setWalletActive(userId, isActive)

    await createAdminAction(adminUserId, "user_wallet_status", "user", userId, {
      legacy: "/api/admin/developer-account/status",
      isActive,
    })

    return NextResponse.json({
      success: true,
      message: `钱包已${isActive ? '激活' : '暂停'}`,
      isActive,
      // 添加废弃警告
      _deprecated: "This API is deprecated. Please use /api/admin/wallet/status instead."
    }, { status: 200 })

  } catch (error) {
    console.error("Error updating developer account status:", error)

    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.MAINTAINER_REQUIRED), code: ERROR_CODES.MAINTAINER_REQUIRED }, { status: 403 })
    }

    await captureApiError(error, '/api/admin/developer-account/status', 'POST')
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
