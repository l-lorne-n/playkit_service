import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@/utils/roles"
import {
  getAvailableGiftsForUser,
  getUserGiftClaims,
  claimGiftForUser
} from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// GET - 获取用户可领取的礼品和已领取记录  
export async function GET() {
  try {
    const { userId, userRole } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    
    // 获取可领取的礼品
    const availableGifts = await getAvailableGiftsForUser(userId, userRole)
    
    // 获取已领取的记录
    const claimedGifts = await getUserGiftClaims(userId)

    return NextResponse.json({
      availableGifts,
      claimedGifts
    }, { status: 200 })

  } catch (error) {
    console.error("Error fetching developer gifts:", error)
    await captureApiError(error, "/api/developer/gifts", "GET")
    return NextResponse.json(
      { error: "获取礼品信息失败" },
      { status: 500 }
    )
  }
}

// POST - 领取礼品
export async function POST(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])

    const { giftName } = await request.json()

    if (!giftName) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.GIFT_NAME_REQUIRED), code: ERROR_CODES.GIFT_NAME_REQUIRED }, { status: 400 })
    }

    const result = await claimGiftForUser(userId, giftName)

    if (result.success) {
      return NextResponse.json({
        success: true,
        message: result.message,
        amount: result.amount
      }, { status: 200 })
    } else {
      return NextResponse.json({
        success: false,
        message: result.message
      }, { status: 400 })
    }

  } catch (error) {
    console.error("Error claiming developer gift:", error)
    await captureApiError(error, "/api/developer/gifts", "POST")
    return NextResponse.json(
      { error: "领取礼品失败" },
      { status: 500 }
    )
  }
}