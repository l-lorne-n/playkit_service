/**
 * 统一钱包 PaymentIntent 创建 API
 * POST /api/wallet/create-payment-intent
 *
 * 使用 Stripe PaymentIntent 创建嵌入式支付。统一以 USD 收款；支付方式由
 * Stripe 动态支付方式（Dashboard 配置）按客户/币种呈现（卡、微信、支付宝等）。
 * 汇率仅用于充值时的预览展示（见 /api/geolocation），不参与收款。
 *
 * 实际到账金额以 amount_usd 为准
 */

import { type NextRequest, NextResponse } from "next/server"
import { getStripeInstance } from "@/lib/stripe"
import {
  validateRechargeAmount,
  getRechargePackage,
} from "@/lib/currency-display"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { capturePaymentError } from "@playkit/common/sentry"
import { db } from "@playkit/db"
import { pending_payments } from "@playkit/db/schema"
import { requireWalletScope } from "@/utils/wallet-scope"

export async function POST(request: NextRequest) {
  try {
    const scope = await requireWalletScope("wallet:manage")
    if (!scope.ok) {
      return NextResponse.json(
        { error: scope.message, code: scope.code },
        { status: scope.status },
      )
    }
    const { ownerId, userId } = scope.ctx

    const { packageId, customAmount } = await request.json()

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

    // 统一以 USD 收款。动态支付方式（Dashboard 配置）按客户/币种呈现卡/微信/支付宝等，
    // 重定向类方式（如微信）以 USD 计价、结账时由方式侧换汇。
    const paymentCurrency = "usd"
    const paymentAmountCents = priceInCents

    const paymentIntentParams: Parameters<typeof stripe.paymentIntents.create>[0] = {
      amount: paymentAmountCents,
      currency: paymentCurrency,
      automatic_payment_methods: { enabled: true },
      metadata: {
        owner_id: ownerId,
        actor_user_id: userId,
        amount_usd: amountUsd.toString(),
        account_type: "unified",
        package_id: packageId,
        original_currency: "usd",
      },
      description: `Wallet Recharge ${displayName}`,
    }

    const paymentIntent = await stripe.paymentIntents.create(paymentIntentParams)

    // 保存 pending_payments，供 webhook 充值时核对
    const paymentAmountDisplay = paymentAmountCents / 100
    try {
      await db.insert(pending_payments).values({
        session_id: paymentIntent.id,
        user_id: ownerId,
        account_type: "unified",
        currency: paymentCurrency,
        amount: paymentAmountDisplay.toString(),
        amount_usd: amountUsd.toString(),
        payment_intent: paymentIntent.id,
        metadata: {
          owner_id: ownerId,
          actor_user_id: userId,
        },
        status: "pending",
      })
    } catch (dbError) {
      console.error("[WALLET PAYMENT INTENT] Failed to save to database:", dbError)
      await capturePaymentError(dbError, "create_wallet_payment_intent", {
        userId,
        ownerId,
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
