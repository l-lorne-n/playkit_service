import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getAvailablePromotionsForUser, calculatePromotionDiscount } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// GET - 获取用户可用的充值活动
export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const amount = parseFloat(searchParams.get('amount') || '0')

    if (!amount || amount <= 0) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_AMOUNT), code: ERROR_CODES.INVALID_AMOUNT }, { status: 400 })
    }

    // 获取用户可用的充值活动
    const promotions = await getAvailablePromotionsForUser(userId, amount)

    // 计算每个活动的优惠金额和最终价格
    const promotionsWithDiscount = promotions.map((promotion: any) => {
      const discountAmount = calculatePromotionDiscount(amount, promotion)
      const finalAmount = amount - discountAmount

      return {
        ...promotion,
        discountAmount,
        finalAmount
      }
    })

    return NextResponse.json({
      success: true,
      promotions: promotionsWithDiscount
    }, { status: 200 })

  } catch (error) {
    console.error("Error fetching available promotions:", error)
    await captureApiError(error, "/api/recharge-promotions/available", "GET")
    return NextResponse.json(
      { error: "Failed to fetch available promotions" },
      { status: 500 }
    )
  }
}
