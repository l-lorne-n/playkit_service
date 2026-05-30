import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { migrateTemplatesToNewKey } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

// POST /api/admin/key-vault/[keyId]/migrate - 将使用此密钥的模板迁移到新密钥
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ keyId: string }> }
) {
  try {
    const { keyId } = await params
    console.log("[KEY-VAULT] MIGRATE request received for keyId:", keyId)
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    console.log("[KEY-VAULT] MIGRATE Auth successful, userId:", userId, "role:", userRole)

    const body = await request.json()
    const { targetKeyId } = body

    if (!targetKeyId) {
      return NextResponse.json(
        { error: "目标密钥ID不能为空" },
        { status: 400 }
      )
    }

    // 执行迁移
    const result = await migrateTemplatesToNewKey(keyId, targetKeyId, userId)

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: 400 }
      )
    }

    return NextResponse.json({
      message: "迁移成功",
      migratedCount: result.migratedCount
    })

  } catch (error) {
    console.error("[KEY-VAULT] MIGRATE error:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }

    await captureApiError(error, '/api/admin/key-vault/[keyId]/migrate', 'POST')
    return NextResponse.json(
      { error: "迁移失败" },
      { status: 500 }
    )
  }
}
