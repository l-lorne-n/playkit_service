import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { testProviderKey } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

// POST /api/admin/key-vault/[keyId]/test - 测试provider密钥的有效性
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ keyId: string }> }
) {
  try {
    const { keyId } = await params
    console.log("[KEY-VAULT] TEST request received for keyId:", keyId)
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    console.log("[KEY-VAULT] TEST Auth successful, userId:", userId, "role:", userRole)

    // 测试密钥
    const testResult = await testProviderKey(keyId)

    return NextResponse.json({
      success: testResult.success,
      error: testResult.error || null,
      responseTime: testResult.responseTime,
      testedModel: testResult.testedModel || null,
      message: testResult.success 
        ? `密钥测试成功 (测试模型: ${testResult.testedModel || '未知'})` 
        : `密钥测试失败: ${testResult.error}`
    })

  } catch (error) {
    console.error("[KEY-VAULT] TEST error:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/key-vault/[keyId]/test", "POST")
    return NextResponse.json(
      {
        success: false,
        error: "Failed to test provider key",
        message: "密钥测试过程中发生错误"
      },
      { status: 500 }
    )
  }
}