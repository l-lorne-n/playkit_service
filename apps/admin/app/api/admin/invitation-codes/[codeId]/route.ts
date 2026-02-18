import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { deactivateInvitationCode, getInvitationCodeUses } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

interface Context {
  params: Promise<{ codeId: string }>
}

// 获取邀请码使用记录
export async function GET(request: NextRequest, context: Context) {
  try {
    const { userId: adminUserId } = await requireRole(["administrator", "super_admin", "creator"])
    const { codeId } = await context.params
    
    console.log(`[SERVER] Admin ${adminUserId} requesting invitation code uses for ${codeId}`)
    
    const uses = await getInvitationCodeUses(codeId)
    
    return NextResponse.json({
      success: true,
      uses
    })
  } catch (error) {
    console.error("[SERVER] Failed to fetch invitation code uses:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/invitation-codes/[codeId]", "GET")
    return NextResponse.json({ error: "获取邀请码使用记录失败" }, { status: 500 })
  }
}

// 禁用邀请码
export async function DELETE(request: NextRequest, context: Context) {
  try {
    const { userId: adminUserId } = await requireRole(["administrator", "super_admin", "creator"])
    const { codeId } = await context.params
    
    console.log(`[SERVER] Admin ${adminUserId} deactivating invitation code ${codeId}`)
    
    await deactivateInvitationCode(codeId, adminUserId)
    
    console.log(`[SERVER] Deactivated invitation code: ${codeId}`)
    
    return NextResponse.json({
      success: true,
      message: "邀请码已禁用"
    })
  } catch (error) {
    console.error("[SERVER] Failed to deactivate invitation code:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/invitation-codes/[codeId]", "DELETE")
    return NextResponse.json({ error: "禁用邀请码失败" }, { status: 500 })
  }
}