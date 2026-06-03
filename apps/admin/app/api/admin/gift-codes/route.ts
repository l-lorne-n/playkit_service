import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { createGiftCode, getGiftCodes, deactivateGiftCode, createAdminAction } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function POST(request: NextRequest) {
  console.log("[API] POST /api/admin/gift-codes - Starting request")

  try {
    const { userId, userRole } = await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])
    console.log("[API] Current user:", userId, "Role:", userRole)

    const body = await request.json()
    console.log("[API] Request body:", body)

    const { action } = body

    if (action === "toggle") {
      // Handle toggle gift code active status
      const { id, isActive } = body
      console.log("[API] Toggling gift code:", id, "to active:", isActive)

      if (!id) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.GIFT_CODE_ID_REQUIRED), code: ERROR_CODES.GIFT_CODE_ID_REQUIRED }, { status: 400 })
      }

      try {
        if (isActive) {
          // Activate gift code - we don't have an activate function, so we'll skip for now
          console.log("[API] Activating gift code not implemented yet")
          return NextResponse.json({ error: getErrorMessage(ERROR_CODES.ACTIVATE_NOT_IMPLEMENTED), code: ERROR_CODES.ACTIVATE_NOT_IMPLEMENTED }, { status: 501 })
        } else {
          // Deactivate gift code
          const deactivatedGiftCode = await deactivateGiftCode(id, userId)
          console.log("[API] Gift code deactivated:", deactivatedGiftCode.code)

          await createAdminAction(userId, "gift_code_deactivate", "gift_code", id, {
            actorRole: userRole,
            code: deactivatedGiftCode.code,
          })

          return NextResponse.json({
            success: true,
            message: "Gift code deactivated successfully",
            giftCode: {
              id: deactivatedGiftCode.id,
              code: deactivatedGiftCode.code,
              isActive: deactivatedGiftCode.is_active,
            },
          })
        }
      } catch (error) {
        console.error("[API] Error toggling gift code:", error)
        await captureApiError(error, "/api/admin/gift-codes", "POST")
        return NextResponse.json(
          {
            error: "Failed to toggle gift code",
            details: error instanceof Error ? error.message : "Unknown error",
          },
          { status: 500 },
        )
      }
    }

    // Handle create gift code
    const { credits, maxUses, expiresIn } = body

    // Validate input
    if (!credits || credits <= 0) {
      console.log("[API] Invalid credits:", credits)
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.CREDITS_MUST_BE_POSITIVE), code: ERROR_CODES.CREDITS_MUST_BE_POSITIVE }, { status: 400 })
    }

    if (!maxUses || maxUses <= 0) {
      console.log("[API] Invalid maxUses:", maxUses)
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.MAX_USES_MUST_BE_POSITIVE), code: ERROR_CODES.MAX_USES_MUST_BE_POSITIVE }, { status: 400 })
    }

    // Calculate expiration date
    let expiresAt: string | undefined
    if (expiresIn && expiresIn > 0) {
      const expireDate = new Date()
      expireDate.setDate(expireDate.getDate() + expiresIn)
      expiresAt = expireDate.toISOString()
      console.log("[API] Calculated expiration date:", expiresAt)
    }

    console.log("[API] Creating gift code with:", { credits, maxUses, expiresAt, userId })
    const giftCode = await createGiftCode(credits, maxUses, userId, expiresAt)
    console.log("[API] Gift code created successfully:", giftCode.code)

    await createAdminAction(userId, "gift_code_create", "gift_code", giftCode.id, {
      actorRole: userRole,
      code: giftCode.code,
      credits: giftCode.credits,
      maxUses: giftCode.max_uses,
    })

    return NextResponse.json({
      success: true,
      giftCode: {
        id: giftCode.id,
        code: giftCode.code,
        credits: giftCode.credits,
        maxUses: giftCode.max_uses,
        currentUses: giftCode.current_uses,
        expiresAt: giftCode.expires_at,
        createdAt: giftCode.created_at,
      },
    })
  } catch (error) {
    console.error("[API] Error in POST /api/admin/gift-codes:", error)

    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.MAINTAINER_REQUIRED), code: ERROR_CODES.MAINTAINER_REQUIRED }, { status: 403 })
    }

    await captureApiError(error, "/api/admin/gift-codes", "POST")
    return NextResponse.json(
      {
        error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR),
        code: ERROR_CODES.INTERNAL_ERROR,
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    )
  }
}

export async function GET(request: NextRequest) {
  console.log("[API] GET /api/admin/gift-codes - Starting gift codes fetch")

  try {
    const { userId, userRole } = await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])
    console.log("[API] Current user:", userId, "Role:", userRole)

    console.log("[API] Fetching gift codes from database...")
    const giftCodes = await getGiftCodes()
    console.log("[API] Fetched", giftCodes.length, "gift codes")

    const formattedGiftCodes = giftCodes.map((code) => ({
      id: code.id,
      code: code.code,
      credits: Number(code.credits), // Convert to number
      maxUses: code.max_uses,
      currentUses: code.current_uses,
      expiresAt: code.expires_at,
      isActive: code.is_active,
      createdAt: code.created_at,
      createdBy: code.created_by,
    }))

    console.log("[API] Returning formatted gift codes:", formattedGiftCodes.length)

    return NextResponse.json({
      success: true,
      giftCodes: formattedGiftCodes,
    })
  } catch (error) {
    console.error("[API] Error fetching gift codes:", error)

    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.MAINTAINER_REQUIRED), code: ERROR_CODES.MAINTAINER_REQUIRED }, { status: 403 })
    }

    await captureApiError(error, "/api/admin/gift-codes", "GET")
    return NextResponse.json(
      {
        error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR),
        code: ERROR_CODES.INTERNAL_ERROR,
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    )
  }
}

export async function DELETE(request: NextRequest) {
  console.log("[API] DELETE /api/admin/gift-codes - Starting gift code deactivation")

  try {
    const { userId, userRole } = await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])
    console.log("[API] Current user:", userId, "Role:", userRole)

    const { searchParams } = new URL(request.url)
    const giftCodeId = searchParams.get("id")
    console.log("[API] Gift code ID to deactivate:", giftCodeId)

    if (!giftCodeId) {
      console.log("[API] No gift code ID provided")
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.GIFT_CODE_ID_REQUIRED), code: ERROR_CODES.GIFT_CODE_ID_REQUIRED }, { status: 400 })
    }

    console.log("[API] Deactivating gift code:", giftCodeId)
    const deactivatedGiftCode = await deactivateGiftCode(giftCodeId, userId)
    console.log("[API] Gift code deactivated successfully:", deactivatedGiftCode.code)

    await createAdminAction(userId, "gift_code_deactivate", "gift_code", giftCodeId, {
      actorRole: userRole,
      code: deactivatedGiftCode.code,
    })

    return NextResponse.json({
      success: true,
      message: "Gift code deactivated successfully",
      giftCode: {
        id: deactivatedGiftCode.id,
        code: deactivatedGiftCode.code,
        isActive: deactivatedGiftCode.is_active,
      },
    })
  } catch (error) {
    console.error("[API] Error deactivating gift code:", error)

    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.MAINTAINER_REQUIRED), code: ERROR_CODES.MAINTAINER_REQUIRED }, { status: 403 })
    }

    await captureApiError(error, "/api/admin/gift-codes", "DELETE")
    return NextResponse.json(
      {
        error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR),
        code: ERROR_CODES.INTERNAL_ERROR,
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    )
  }
}
