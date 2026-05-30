import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import {
  updateProviderKey,
  deleteProviderKey,
} from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"

// PUT /api/admin/key-vault/[keyId] - 更新provider密钥
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ keyId: string }> }
) {
  try {
    const { keyId } = await params
    console.log("[KEY-VAULT] PUT request received for keyId:", keyId)
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    console.log("[KEY-VAULT] PUT Auth successful, userId:", userId, "role:", userRole)

    const body = await request.json()
    const { keyName, description, apiKey, isActive, expiresAt } = body

    // 更新密钥
    const updatedKey = await updateProviderKey(keyId, {
      keyName,
      description,
      apiKey,
      isActive,
      expiresAt,
      adminUserId: userId
    })

    if (!updatedKey) {
      throw new Error("更新密钥失败，返回空值")
    }

    // 确保返回的数据可以JSON序列化
    const serializedKey = {
      id: updatedKey.id,
      provider: updatedKey.provider,
      key_name: updatedKey.key_name,
      description: updatedKey.description,
      is_active: updatedKey.is_active,
      usage_count: updatedKey.usage_count,
      consecutive_errors: updatedKey.consecutive_errors,
      last_used_at: updatedKey.last_used_at,
      last_success_at: updatedKey.last_success_at,
      last_error_at: updatedKey.last_error_at,
      expires_at: updatedKey.expires_at,
      created_at: updatedKey.created_at,
      updated_at: updatedKey.updated_at
    }

    return NextResponse.json(serializedKey)

  } catch (error) {
    console.error("[KEY-VAULT] PUT error:", error)
    
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }
    
    // 检查是否是重复密钥错误
    if (error instanceof Error && error.message.includes("已存在")) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 }
      )
    }

    if (error instanceof Error && error.message.includes("not found")) {
      return NextResponse.json(
        { error: "Provider key not found" },
        { status: 404 }
      )
    }

    await captureApiError(error, '/api/admin/key-vault/[keyId]', 'PUT')
    return NextResponse.json(
      { error: "Failed to update provider key" },
      { status: 500 }
    )
  }
}

// DELETE /api/admin/key-vault/[keyId] - 删除provider密钥
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ keyId: string }> }
) {
  const { keyId } = await params
  try {
    console.log("[KEY-VAULT] DELETE request received for keyId:", keyId)
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    console.log("[KEY-VAULT] DELETE Auth successful, userId:", userId, "role:", userRole)

    // 删除密钥
    const result = await deleteProviderKey(keyId, userId)

    if (!result.success) {
      if (result.errorCode === ERROR_CODES.KEY_NOT_FOUND) {
        return NextResponse.json(
          { error: getErrorMessage(result.errorCode), code: result.errorCode },
          { status: 404 }
        )
      }

      if (result.errorCode === ERROR_CODES.KEY_IN_USE) {
        return NextResponse.json(
          {
            error: getErrorMessage(result.errorCode),
            code: result.errorCode,
            templatesUsingKey: result.templatesUsingKey
          },
          { status: 409 }
        )
      }

      // KEY_DELETE_FAILED or other errors
      return NextResponse.json(
        { error: getErrorMessage(result.errorCode!), code: result.errorCode },
        { status: 500 }
      )
    }

    return NextResponse.json({ message: "Provider key deleted successfully" })

  } catch (error) {
    console.error("[KEY-VAULT] DELETE error:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }

    await captureApiError(error, '/api/admin/key-vault/[keyId]', 'DELETE')
    return NextResponse.json(
      { error: "Failed to delete provider key" },
      { status: 500 }
    )
  }
}