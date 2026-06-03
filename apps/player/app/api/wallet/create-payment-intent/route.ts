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
import * as Sentry from "@sentry/nextjs"
import { getStripeInstance } from "@/lib/stripe"
import { db, generateUUID } from "@playkit/db"
import { pending_payments } from "@playkit/db/schema"
import {
  USD_RECHARGE_PACKAGES,
  validateRechargeAmount,
  getRechargePackage,
} from "@/lib/currency-display"

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { packageId, customAmount } = body

    // 处理套餐选择
    let amountUsd: number
    let priceInCents: number
    let displayName: string

    if (packageId === 'custom' && customAmount !== undefined) {
      // 自定义金额
      amountUsd = parseFloat(customAmount)
      const validation = validateRechargeAmount(amountUsd)
      if (!validation.valid) {
        return NextResponse.json(
          { error: validation.error },
          { status: 400 }
        )
      }
      priceInCents = Math.round(amountUsd * 100)
      displayName = `$${amountUsd.toFixed(2)}`
    } else if (packageId) {
      // 套餐选择
      const pkg = getRechargePackage(packageId)
      if (!pkg) {
        return NextResponse.json(
          { error: "Invalid package" },
          { status: 400 }
        )
      }
      amountUsd = pkg.amountUsd
      priceInCents = pkg.priceInCents
      displayName = pkg.displayName
    } else {
      return NextResponse.json(
        { error: "Please select a package or enter a custom amount" },
        { status: 400 }
      )
    }

    const stripe = getStripeInstance()

    // 统一以 USD 收款。汇率仅用于充值预览（见 /api/geolocation），不参与收款。
    // 支付方式由 Stripe 动态支付方式（Dashboard 配置）按客户/币种呈现卡/微信/支付宝等。
    const paymentCurrency = 'usd'
    const paymentAmountCents = priceInCents

    console.log(`[WALLET PAYMENT INTENT] User ${userId}, amount: $${amountUsd} (USD ${(paymentAmountCents / 100).toFixed(2)})`)

    // 创建 PaymentIntent
    const paymentIntentParams: Parameters<typeof stripe.paymentIntents.create>[0] = {
      amount: paymentAmountCents,
      currency: paymentCurrency,
      automatic_payment_methods: { enabled: true },
      metadata: {
        user_id: userId,
        amount_usd: amountUsd.toString(),
        account_type: 'unified',
        package_id: packageId,
        original_currency: 'usd',
      },
      description: `Wallet Recharge ${displayName}`,
    }

    const paymentIntent = await stripe.paymentIntents.create(paymentIntentParams)

    // 保存到 pending_payments 表
    const pendingId = generateUUID()
    const paymentAmountDisplay = paymentAmountCents / 100
    try {
      const expiresAt = new Date()
      expiresAt.setHours(expiresAt.getHours() + 24)

      await db.insert(pending_payments).values({
        id: pendingId,
        session_id: paymentIntent.id,
        user_id: userId,
        account_type: 'unified',
        currency: paymentCurrency,
        amount: paymentAmountDisplay.toString(),
        amount_usd: amountUsd.toString(),
        payment_intent: paymentIntent.id,
        status: 'pending',
        expires_at: expiresAt.toISOString()
      })

      console.log(`[WALLET PAYMENT INTENT] Saved to database: ${paymentIntent.id}, currency: ${paymentCurrency}, amount: ${paymentAmountDisplay}`)
    } catch (dbError) {
      console.error('[WALLET PAYMENT INTENT] Failed to save to database:', dbError)
      Sentry.captureException(dbError, {
        tags: { api: 'wallet/create-payment-intent', method: 'POST' },
        extra: { userId, paymentIntentId: paymentIntent.id }
      })

      // 如果保存失败，取消 PaymentIntent
      try {
        await stripe.paymentIntents.cancel(paymentIntent.id)
      } catch (cancelError) {
        console.error('[WALLET PAYMENT INTENT] Failed to cancel:', cancelError)
      }

      return NextResponse.json(
        { error: "Failed to create payment record" },
        { status: 500 }
      )
    }

    console.log(`[WALLET PAYMENT INTENT] Created ${paymentIntent.id} for user ${userId}: $${amountUsd} (${paymentCurrency.toUpperCase()} ${paymentAmountDisplay})`)

    return NextResponse.json({
      success: true,
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      amountUsd,
      // 实际支付货币和金额
      paymentCurrency,
      paymentAmount: paymentAmountDisplay,
    })
  } catch (error) {
    console.error("[WALLET PAYMENT INTENT] Error:", error)
    Sentry.captureException(error, {
      tags: { api: 'wallet/create-payment-intent', method: 'POST' }
    })

    return NextResponse.json(
      { error: "Failed to create payment intent" },
      { status: 500 }
    )
  }
}
