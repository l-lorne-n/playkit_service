import { type NextRequest, NextResponse } from "next/server"
import { getStripeInstance } from "@/lib/stripe"
import {
  getAvailablePlayerPromotions,
  calculatePlayerPromotionDiscount,
} from "@playkit/db/operations/player-billing"
import { verifyBearerToken } from "@/lib/auth/token-middleware"
import { currentUser } from "@clerk/nextjs/server"
import { getCurrencyFromRequest, getCurrencySymbol } from "@/lib/geo-utils"
import {
  getCurrencyConfig,
  getPackageConfig,
  createCustomPackage,
  validateAmount,
  type Currency
} from "@/lib/currency-config"
import { db } from "@playkit/db"
import { pending_payments } from "@playkit/db/schema"
import { sql } from "drizzle-orm"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function POST(request: NextRequest) {
  try {
    let userId: string
    let playerToken: string | undefined

    // 先尝试使用Bearer Token（支持playerToken和JWT）
    const authHeader = request.headers.get("authorization")
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const verification = await verifyBearerToken(request)
      if (!verification.success || !verification.userId) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
      }
      userId = verification.userId
      playerToken = verification.token?.id
    } else {
      // 没有Bearer Token，尝试Clerk会话鉴权
      const user = await currentUser()
      if (!user) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
      }
      userId = user.id
      playerToken = undefined
    }

    const { packageId, customAmount, promotionId, dryRun } = await request.json()

    // 如果是dryRun模式，只返回货币配置
    if (dryRun) {
      const currency: Currency = getCurrencyFromRequest(request)
      const currencySymbol = getCurrencySymbol(currency)
      return NextResponse.json({
        currency,
        currencySymbol
      })
    }

    // 根据IP地址判断使用的货币
    const currency: Currency = getCurrencyFromRequest(request)
    const currencyConfig = getCurrencyConfig(currency)
    const currencySymbol = getCurrencySymbol(currency)

    console.log(`[Player Recharge] Currency detected: ${currency} (${currencySymbol})`)

    // 处理自定义金额
    let selectedPackage
    let finalAmount: number
    let originalAmount: number

    if (packageId === "custom" && customAmount) {
      // 验证自定义金额
      const amount = parseFloat(customAmount)
      const validation = validateAmount(amount, currency)

      if (!validation.valid) {
        return NextResponse.json({ error: validation.message }, { status: 400 })
      }

      // 创建自定义套餐
      selectedPackage = createCustomPackage(amount, currency)
      originalAmount = amount
      finalAmount = amount
    } else {
      // 使用预设套餐
      const pkg = getPackageConfig(packageId, currency)
      if (!pkg) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_PACKAGE), code: ERROR_CODES.INVALID_PACKAGE }, { status: 400 })
      }

      selectedPackage = pkg
      originalAmount = pkg.amount
      finalAmount = pkg.amount
    }

    // 处理充值活动优惠
    let promotion = null
    let discountAmount = 0
    let finalPrice = selectedPackage.price

    if (promotionId) {
      // 获取玩家可用的充值活动（优惠统一按原始金额计算）
      const availablePromotions = await getAvailablePlayerPromotions(userId, originalAmount)
      promotion = availablePromotions.find(p => p.id === promotionId)

      if (promotion) {
        // 计算优惠金额
        discountAmount = calculatePlayerPromotionDiscount(originalAmount, promotion)
        finalAmount = originalAmount - discountAmount

        // 更新最终价格（转换为分/美分）
        finalPrice = Math.round(finalAmount * 100)

        // 注意：获得的 credits 数量不变，按原始充值金额计算
        // 例如：CNY充值100元可得1000 Credits，优惠后实付80元，仍得1000 Credits
        // 例如：USD充值$19.99可得1000 Credits，优惠后实付$15.99，仍得1000 Credits

        console.log('Player promotion applied:', {
          promotionId,
          originalAmount,
          discountAmount,
          finalAmount,
          finalPrice,
          creditsGranted: selectedPackage.credits
        })
      }
    }

    // 使用延迟初始化的Stripe实例
    const stripe = getStripeInstance()

    // 确保URL有正确的协议
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://localhost:3000"
    const successUrl = `${baseUrl}/playerPortal/recharge/success?session_id={CHECKOUT_SESSION_ID}`
    const cancelUrl = `${baseUrl}/playerPortal/recharge`

    console.log("Creating player checkout session with URLs:", { successUrl, cancelUrl, currency })

    // 根据货币决定支付方式
    const paymentMethodTypes = currency === 'cny'
      ? ["card", "alipay", "wechat_pay"] as const
      : ["card"] as const // USD只支持信用卡

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sessionConfig: any = {
      payment_method_types: paymentMethodTypes,
      payment_method_options: currency === 'cny' ? {
        wechat_pay: {
          client: "web"
        }
      } : undefined,
      line_items: [
        {
          price_data: {
            currency: currency,
            product_data: {
              name: promotion
                ? `${selectedPackage.displayName} (${promotion.display_name})`
                : selectedPackage.displayName,
              description: promotion
                ? `充值 ${currencySymbol}${originalAmount.toFixed(2)}，获得 ${selectedPackage.credits} Credits - 优惠${currencySymbol}${discountAmount.toFixed(2)}`
                : `充值 ${currencySymbol}${originalAmount.toFixed(2)}，获得 ${selectedPackage.credits} Credits`,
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
        accountType: 'player', // 标识为玩家充值
        userId,
        playerToken: playerToken || '',
        packageId,
        currency: currency, // 货币类型
        creditsGranted: selectedPackage.credits.toString(), // 获得的Credits数量
        amount: finalAmount.toString(), // 实际支付金额
        originalAmount: originalAmount.toString(), // 原始金额
        discountAmount: discountAmount.toString(), // 优惠金额
        promotionId: promotion?.id || '',
      },
    }
    const session = await stripe.checkout.sessions.create(sessionConfig)

    // 💾 保存支付会话到数据库（防止webhook中metadata被篡改）
    try {
      await db.insert(pending_payments).values({
        session_id: session.id,
        user_id: userId,
        account_type: 'player',
        currency: currency,
        amount: finalAmount.toString(),
        credits_granted: selectedPackage.credits.toString(),
        promotion_id: promotion?.id || null,
        original_amount: originalAmount.toString(),
        discount_amount: discountAmount.toString(),
        player_token: playerToken || null,
      })
      console.log('Player payment session saved to database:', session.id)
    } catch (dbError) {
      console.error('Failed to save player payment session to database:', dbError)
      // 注意：即使数据库保存失败，仍然返回session（用户可以支付，但webhook会失败）
      // 这样可以避免用户体验问题，管理员可以手动处理
    }

    return NextResponse.json({
      sessionId: session.id,
      checkoutUrl: session.url,
      currency: currency,
      currencySymbol: currencySymbol,
      creditsToGrant: selectedPackage.credits,
      amount: finalAmount,
      originalAmount: originalAmount,
      discount: discountAmount
    })
  } catch (error) {
    console.error("Error creating player checkout session:", error)
    await captureApiError(error, "/api/player/recharge/create-checkout-session", "POST")
    return NextResponse.json(
      {
        error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR),
        code: ERROR_CODES.INTERNAL_ERROR,
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    )
  }
}
