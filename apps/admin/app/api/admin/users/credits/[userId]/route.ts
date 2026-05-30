/**
 * @deprecated 此 API 已废弃，请使用 /api/admin/wallet/[userId]
 * 
 * 保留此文件以保持向后兼容，所有请求将被转发到新的统一钱包 API
 * 计划在下个主版本中删除
 */

import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { ensureWallet } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

// 获取指定用户的积分信息 -> 转发到统一钱包
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  // 记录废弃警告
  console.warn("[DEPRECATED] /api/admin/users/credits/[userId] is deprecated. Use /api/admin/wallet/[userId] instead.")

  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { userId } = await params

    if (!userId) {
      return NextResponse.json({ error: "用户ID是必需的" }, { status: 400 })
    }

    // 使用新的统一钱包系统
    const wallet = await ensureWallet(userId)

    return NextResponse.json({
      userId: userId,
      credits: wallet.balance_usd,
      // 添加废弃警告
      _deprecated: "This API is deprecated. Please use /api/admin/wallet/[userId] instead."
    })
  } catch (error) {
    console.error("[SERVER] Failed to get user credits:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/users/credits/[userId]", "GET")
    return NextResponse.json({ error: "获取积分失败" }, { status: 500 })
  }
}
