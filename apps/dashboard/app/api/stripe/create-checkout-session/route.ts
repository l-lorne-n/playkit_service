import { type NextRequest, NextResponse } from "next/server"
import { getStripeInstance, CREDIT_PACKAGES } from "@/lib/stripe"
import { getAvailablePromotionsForUser, calculatePromotionDiscount } from "@playkit/db/operations/developer-billing"
import { db } from "@playkit/db"
import { pending_payments } from "@playkit/db/schema"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { capturePaymentError } from "@playkit/common/sentry"
import { requireWalletScope } from "@/utils/wallet-scope"

export async function POST(request: NextRequest) {
  try {
    const scope = await requireWalletScope("wallet:manage")
    if (!scope.ok) {
      return NextResponse.json({ error: scope.message, code: scope.code }, { status: scope.status })
    }
    const { ownerId, userId } = scope.ctx

    const { packageId, customAmount, promotionId } = await request.json()

    // 处理自定义金额
    let selectedPackage
    if (packageId === "custom" && customAmount) {
      // 验证自定义金额
      const amount = parseFloat(customAmount)
      if (isNaN(amount) || amount < 10 || amount > 10000) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_CUSTOM_AMOUNT), code: ERROR_CODES.INVALID_CUSTOM_AMOUNT }, { status: 400 })
      }

      // 创建自定义套餐
      selectedPackage = {
        id: "custom",
        name: `$${amount} 充值`,
        credits: amount,
        price: Math.round(amount * 100), // 转换为分
        description: `自定义充值金额 $${amount}`
      }
    } else {
      // 使用预设套餐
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
      // 获取用户可用的充值活动
      const availablePromotions = await getAvailablePromotionsForUser(ownerId, selectedPackage.credits)
      promotion = availablePromotions.find(p => p.id === promotionId)

      if (promotion) {
        // 计算优惠金额
        discountAmount = calculatePromotionDiscount(selectedPackage.credits, promotion)
        const discountedAmount = selectedPackage.credits - discountAmount

        // 更新最终价格（转换为分）
        finalPrice = Math.round(discountedAmount * 100)
        // 注意：充值的 credits 数量不变，只是支付金额减少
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

    // 使用延迟初始化的Stripe实例
    const stripe = getStripeInstance()

    // 确保URL有正确的协议
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://localhost:3000"
    const successUrl = `${baseUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`
    const cancelUrl = `${baseUrl}/payment/cancel`

    console.log("Creating checkout session with URLs:", { successUrl, cancelUrl })

    // 统一以 USD 收款；支付方式由 Stripe 动态支付方式（Dashboard 配置）按客户呈现。
    const session = await stripe.checkout.sessions.create({
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: promotion
                ? `${selectedPackage.name} (${promotion.display_name})`
                : selectedPackage.name,
              description: promotion
                ? `${selectedPackage.description || `开发者账户充值 ${selectedPackage.name}`} - 优惠$${discountAmount.toFixed(2)}`
                : selectedPackage.description || `开发者账户充值 ${selectedPackage.name}`,
            },
            unit_amount: finalPrice,
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: {
        ownerId,
        actorUserId: userId,
        packageId,
        credits: finalCredits.toString(),
        promotionId: promotion?.id || '',
        originalAmount: selectedPackage.credits.toString(),
        discountAmount: discountAmount.toString(),
        finalAmount: (selectedPackage.credits - discountAmount).toString(),
      },
    });

    // 💾 保存支付会话到数据库（防止webhook中metadata被篡改）
    const finalAmount = selectedPackage.credits - discountAmount
    try {
      await db.insert(pending_payments).values({
        session_id: session.id,
        user_id: ownerId,
        account_type: 'developer',
        currency: 'usd',
        amount: finalAmount.toString(),
        credits_granted: finalCredits.toString(),
        promotion_id: promotion?.id || null,
        original_amount: selectedPackage.credits.toString(),
        discount_amount: discountAmount.toString(),
        metadata: {
          owner_id: ownerId,
          actor_user_id: userId,
        },
      })
      console.log('Payment session saved to database:', session.id)
    } catch (dbError) {
      console.error('Failed to save payment session to database:', dbError)
      await capturePaymentError(dbError, "save_checkout_session", {
        userId,
        ownerId,
        amount: finalAmount,
      })
      // 注意：即使数据库保存失败，仍然返回session（用户可以支付，但webhook会失败）
      // 这样可以避免用户体验问题，管理员可以手动处理
    }

    return NextResponse.json({
      sessionId: session.id,
      checkoutUrl: session.url
    });
  } catch (error) {
    console.error("Error creating checkout session:", error);
    await capturePaymentError(error, "create_checkout_session", {
      // userId may not be available if auth failed
    })
    return NextResponse.json(
      {
        error: "Failed to create checkout session",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
