import { type NextRequest, NextResponse } from "next/server"
import { currentUser } from "@clerk/nextjs/server"
import { redeemGiftCode } from "@/lib/database"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function POST(request: NextRequest) {
  console.log("[API] POST /api/player/gift-codes/redeem - Starting redemption")

  try {
    const user = await currentUser()
    console.log("[API] Current user:", user?.id)

    if (!user) {
      console.log("[API] No user found, returning 401")
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const body = await request.json()
    console.log("[API] Request body:", body)

    const { code } = body

    if (!code || typeof code !== "string" || code.trim().length === 0) {
      console.log("[API] Invalid gift code:", code)
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.GIFT_CODE_REQUIRED), code: ERROR_CODES.GIFT_CODE_REQUIRED }, { status: 400 })
    }

    const trimmedCode = code.trim().toUpperCase()
    console.log("[API] Attempting to redeem gift code:", trimmedCode, "for user:", user.id)

    const result = await redeemGiftCode(trimmedCode, user.id)
    console.log("[API] Redemption result:", result)

    if (result.success) {
      return NextResponse.json({
        success: true,
        message: result.message,
        amountUsd: result.amountUsd,
      })
    } else {
      return NextResponse.json(
        {
          success: false,
          error: result.message,
        },
        { status: 400 },
      )
    }
  } catch (error) {
    console.error("[API] Error redeeming gift code:", error)
    await captureApiError(error, "/api/player/gift-codes/redeem", "POST")
    return NextResponse.json(
      {
        success: false,
        error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR),
        code: ERROR_CODES.INTERNAL_ERROR,
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    )
  }
}
