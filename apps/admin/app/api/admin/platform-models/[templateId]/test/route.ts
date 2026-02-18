import { NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { testPlatformModelTemplate } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

// POST /api/admin/platform-models/[templateId]/test - 测试平台模型模板的有效性
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ templateId: string }> }
) {
  try {
    const { templateId } = await params
    console.log("[PLATFORM-MODEL] TEST request received for templateId:", templateId)
    const { userId, userRole } = await requireRole(["administrator", "super_admin", "creator"])
    console.log("[PLATFORM-MODEL] TEST Auth successful, userId:", userId, "role:", userRole)

    // 测试平台模型模板
    const testResult = await testPlatformModelTemplate(templateId)

    return NextResponse.json({
      success: testResult.success,
      error: testResult.error || null,
      responseTime: testResult.responseTime,
      message: testResult.success 
        ? "模板测试成功" 
        : `模板测试失败: ${testResult.error}`
    })

  } catch (error) {
    console.error("[PLATFORM-MODEL] TEST error:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/platform-models/[templateId]/test", "POST")
    return NextResponse.json(
      {
        success: false,
        error: "Failed to test platform model template",
        message: "模板测试过程中发生错误"
      },
      { status: 500 }
    )
  }
}