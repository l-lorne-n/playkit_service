import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getStripeInstance, CREDIT_PACKAGES } from "@/lib/stripe"
import { getAvailablePromotionsForUser, calculatePromotionDiscount } from "@playkit/db/operations/developer-billing"
import { db } from "@playkit/db"
import { pending_payments } from "@playkit/db/schema"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { capturePaymentError } from "@playkit/common/sentry"

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const { packageId, customAmount, promotionId } = await request.json()

    // 处理自定义金额
    let selectedPackage
    if (packageId === "custom" && customAmount) {
      const amount = parseFloat(customAmount)
      if (isNaN(amount) || amount < 10 || amount > 10000) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_CUSTOM_AMOUNT), code: ERROR_CODES.INVALID_CUSTOM_AMOUNT }, { status: 400 })
      }

      selectedPackage = {
        id: "custom",
        name: `¥${amount} 充值`,
        credits: amount,
        price: Math.round(amount * 100),
        description: `自定义充值金额 ¥${amount}`
      }
    } else {
      selectedPackage = CREDIT_PACKAGES.find((pkg) => pkg.id === packageId)
      if (!selectedPackage) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_PACKAGE), code: ERROR_CODES.INVALID_PACKAGE }, { status: 400 })
      }
    }

    // 处理充值活动优惠
    let promotion = null
    let discountAmount = 0
    let finalPrice = selectedPackage.price
    let finalCredits = selectedPackage.credits

    if (promotionId) {
      const availablePromotions = await getAvailablePromotionsForUser(userId, selectedPackage.credits)
      promotion = availablePromotions.find(p => p.id === promotionId)

      if (promotion) {
        discountAmount = calculatePromotionDiscount(selectedPackage.credits, promotion)
        const discountedAmount = selectedPackage.credits - discountAmount
        finalPrice = Math.round(discountedAmount * 100)
        finalCredits = selectedPackage.credits

        console.log('Promotion applied:', {
          promotionId,
          originalAmount: selectedPackage.credits,
          discountAmount,
          finalAmount: discountedAmount,
          finalPrice
        })
      }
    }

    const stripe = getStripeInstance()
    const finalAmount = selectedPackage.credits - discountAmount

    // 创建 PaymentIntent
    const paymentIntent = await stripe.paymentIntents.create({
      amount: finalPrice,
      currency: "cny",
      // 支持的支付方式
      payment_method_types: ["card", "alipay", "wechat_pay"],
      payment_method_options: {
        wechat_pay: {
          client: "web"
        }
      },
      metadata: {
        userId,
        packageId,
        credits: finalCredits.toString(),
        promotionId: promotion?.id || '',
        originalAmount: selectedPackage.credits.toString(),
        discountAmount: discountAmount.toString(),
        finalAmount: finalAmount.toString(),
      },
      description: promotion
        ? `${selectedPackage.name} (${promotion.display_name})`
        : selectedPackage.name,
    })

    // 保存支付记录到数据库
    try {
      await db.insert(pending_payments).values({
        session_id: paymentIntent.id,
        user_id: userId,
        account_type: 'developer',
        currency: 'cny',
        amount: finalAmount.toString(),
        credits_granted: finalCredits.toString(),
        promotion_id: promotion?.id || null,
        original_amount: selectedPackage.credits.toString(),
        discount_amount: discountAmount.toString(),
        payment_intent: paymentIntent.id,
      })
      console.log('Payment intent saved to database:', paymentIntent.id)
    } catch (dbError) {
      console.error('Failed to save payment intent to database:', dbError)
      await capturePaymentError(dbError, "save_payment_intent", {
        userId,
        paymentIntentId: paymentIntent.id,
        amount: finalAmount,
      })
      // 如果保存失败，取消 PaymentIntent
      try {
        await stripe.paymentIntents.cancel(paymentIntent.id)
      } catch (cancelError) {
        console.error('Failed to cancel payment intent:', cancelError)
        await capturePaymentError(cancelError, "cancel_payment_intent", {
          userId,
          paymentIntentId: paymentIntent.id,
        })
      }
      return NextResponse.json(
        { error: "Failed to create payment record" },
        { status: 500 }
      )
    }

    return NextResponse.json({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      amount: finalAmount,
      credits: finalCredits,
    })
  } catch (error) {
    console.error("Error creating payment intent:", error)
    await capturePaymentError(error, "create_payment_intent", {
      // userId may not be available if auth failed
    })
    return NextResponse.json(
      {
        error: "Failed to create payment intent",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    )
  }
}
