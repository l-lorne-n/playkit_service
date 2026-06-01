/**
 * 统一钱包 PaymentIntent 创建 API
 * POST /api/wallet/create-payment-intent
 *
 * 使用 Stripe PaymentIntent 创建嵌入式支付
 * - 中国用户：使用 CNY 支付（支持支付宝、微信），USD * 实时汇率 转换
 * - 其他用户：使用 USD 支付（仅信用卡）
 *
 * 实际到账金额以 amount_usd 为准
 */

import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getStripeInstance } from "@/lib/stripe"
import {
  validateRechargeAmount,
  getRechargePackage,
  USD_TO_CNY_DISPLAY_RATE,
} from "@/lib/currency-display"
import { getExchangeRate } from "@playkit/common/redis"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { capturePaymentError } from "@playkit/common/sentry"
import { db } from "@playkit/db"
import { pending_payments } from "@playkit/db/schema"

// 获取 USD 到 CNY 汇率（优先从 Redis 获取实时汇率，回退到展示汇率）
async function getUsdToCnyRate(): Promise<number> {
  try {
    const rate = await getExchangeRate("CNY")
    if (rate) return rate
  } catch (error) {
    console.warn("[WALLET] Failed to get exchange rate from Redis, using default:", error)
  }
  return USD_TO_CNY_DISPLAY_RATE
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED },
        { status: 401 },
      )
    }

    const { packageId, customAmount, isChinaUser } = await request.json()

    // 解析充值金额
    let amountUsd: number
    let priceInCents: number
    let displayName: string

    if (packageId === "custom" && customAmount !== undefined) {
      amountUsd = parseFloat(customAmount)
      const validation = validateRechargeAmount(amountUsd)
      if (!validation.valid) {
        return NextResponse.json(
          { error: validation.error, code: ERROR_CODES.INVALID_CUSTOM_AMOUNT },
          { status: 400 },
        )
      }
      priceInCents = Math.round(amountUsd * 100)
      displayName = `$${amountUsd.toFixed(2)}`
    } else if (packageId) {
      const pkg = getRechargePackage(packageId)
      if (!pkg) {
        return NextResponse.json(
          { error: getErrorMessage(ERROR_CODES.INVALID_PACKAGE), code: ERROR_CODES.INVALID_PACKAGE },
          { status: 400 },
        )
      }
      amountUsd = pkg.amountUsd
      priceInCents = pkg.priceInCents
      displayName = pkg.displayName
    } else {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.INVALID_PACKAGE), code: ERROR_CODES.INVALID_PACKAGE },
        { status: 400 },
      )
    }

    const stripe = getStripeInstance()

    // 支付货币与金额：中国用户走 CNY（支付宝/微信仅支持 CNY），其他用户走 USD
    let paymentCurrency: "usd" | "cny"
    let paymentAmountCents: number
    let paymentMethodTypes: ("card" | "alipay" | "wechat_pay")[]
    let exchangeRate = 1

    if (isChinaUser) {
      paymentCurrency = "cny"
      exchangeRate = await getUsdToCnyRate()
      paymentAmountCents = Math.round(amountUsd * exchangeRate * 100)
      paymentMethodTypes = ["alipay", "wechat_pay", "card"]
    } else {
      paymentCurrency = "usd"
      paymentAmountCents = priceInCents
      paymentMethodTypes = ["card"]
    }

    const paymentIntentParams: Parameters<typeof stripe.paymentIntents.create>[0] = {
      amount: paymentAmountCents,
      currency: paymentCurrency,
      payment_method_types: paymentMethodTypes,
      metadata: {
        user_id: userId,
        amount_usd: amountUsd.toString(),
        account_type: "unified",
        package_id: packageId,
        original_currency: paymentCurrency,
        exchange_rate: exchangeRate.toString(),
      },
      description: `Wallet Recharge ${displayName}`,
    }

    if (isChinaUser) {
      paymentIntentParams.payment_method_options = {
        wechat_pay: { client: "web" },
      }
    }

    const paymentIntent = await stripe.paymentIntents.create(paymentIntentParams)

    // 保存 pending_payments，供 webhook 充值时核对
    const paymentAmountDisplay = paymentAmountCents / 100
    try {
      await db.insert(pending_payments).values({
        session_id: paymentIntent.id,
        user_id: userId,
        account_type: "unified",
        currency: paymentCurrency,
        amount: paymentAmountDisplay.toString(),
        amount_usd: amountUsd.toString(),
        payment_intent: paymentIntent.id,
        status: "pending",
      })
    } catch (dbError) {
      console.error("[WALLET PAYMENT INTENT] Failed to save to database:", dbError)
      await capturePaymentError(dbError, "create_wallet_payment_intent", {
        userId,
        paymentIntentId: paymentIntent.id,
        amount: amountUsd,
      })
      // 保存失败则取消 PaymentIntent，避免出现已付款但无记录的情况
      try {
        await stripe.paymentIntents.cancel(paymentIntent.id)
      } catch (cancelError) {
        console.error("[WALLET PAYMENT INTENT] Failed to cancel:", cancelError)
      }
      return NextResponse.json({ error: "Failed to create payment record" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      amountUsd,
      paymentCurrency,
      paymentAmount: paymentAmountDisplay,
      paymentMethods: paymentMethodTypes,
    })
  } catch (error) {
    console.error("[WALLET PAYMENT INTENT] Error:", error)
    await capturePaymentError(error, "create_wallet_payment_intent", {})
    return NextResponse.json(
      {
        error: "Failed to create payment intent",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    )
  }
}
