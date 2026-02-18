/**
 * Machine Token 鉴权的 PaymentIntent 创建 API
 * POST /api/service/create-payment-intent
 *
 * 供外部服务（如 playmimi）调用，为指定用户创建 Stripe PaymentIntent
 * 使用 MACHINE_VERIFICATION_TOKEN 鉴权
 */

import { type NextRequest } from "next/server"
import { createCorsResponse, handleCorsOptions } from "@/lib/cors"
import { captureApiError } from "@playkit/common/sentry"
import { getStripeInstance } from "@/lib/stripe"
import { db } from "@playkit/db"
import { pending_payments } from "@playkit/db/schema"
import { generateUUID } from "@playkit/db"
import {
  validateRechargeAmount,
  getRechargePackage,
  USD_TO_CNY_DISPLAY_RATE
} from "@/lib/currency-display"
import { getExchangeRate } from "@/lib/redis"

// ============================================
// 类型定义
// ============================================

interface CreatePaymentIntentRequest {
  userId: string              // Clerk user ID (required)
  packageId: string           // 套餐 ID 或 'custom'
  customAmount?: number       // 自定义金额（当 packageId='custom' 时必需）
  isChinaUser?: boolean       // 是否中国用户（决定支付方式）
  returnUrl?: string          // 支付成功后的返回 URL
}

interface CreatePaymentIntentResponse {
  success: true
  clientSecret: string
  paymentIntentId: string
  amountUsd: number
  paymentCurrency: 'usd' | 'cny'
  paymentAmount: number
  paymentMethods: string[]
}

interface ErrorResponse {
  success: false
  error: string
}

// ============================================
// 辅助函数
// ============================================

function createErrorResponse(
  message: string,
  status: number,
  request: NextRequest
) {
  const response: ErrorResponse = {
    success: false,
    error: message
  }
  return createCorsResponse(response, { status }, request)
}

// 获取USD到CNY汇率（优先从Redis获取实时汇率）
async function getUsdToCnyRate(): Promise<number> {
  try {
    const rate = await getExchangeRate('CNY')
    if (rate) {
      return rate
    }
  } catch (error) {
    console.warn('[SERVICE/CREATE-PAYMENT-INTENT] Failed to get exchange rate from Redis, using default:', error)
  }
  return USD_TO_CNY_DISPLAY_RATE // fallback to 7.0
}

// ============================================
// API 处理器
// ============================================

// Handle preflight OPTIONS request
export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

export async function POST(request: NextRequest) {
  const LOG_PREFIX = "[SERVICE/CREATE-PAYMENT-INTENT]"

  try {
    console.log(`${LOG_PREFIX} === CREATE PAYMENT INTENT REQUEST ===`)

    // Step 1: Verify Machine Token
    const authHeader = request.headers.get("Authorization")
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      console.log(`${LOG_PREFIX} ERROR: Missing or invalid Authorization header`)
      return createErrorResponse("Missing or invalid Authorization header", 401, request)
    }

    const providedToken = authHeader.substring(7) // Remove 'Bearer ' prefix
    const machineToken = process.env.MACHINE_VERIFICATION_TOKEN
    if (!machineToken) {
      console.error(`${LOG_PREFIX} ERROR: MACHINE_VERIFICATION_TOKEN not configured`)
      return createErrorResponse("Server configuration error", 500, request)
    }

    if (providedToken !== machineToken) {
      console.log(`${LOG_PREFIX} ERROR: Invalid machine verification token`)
      return createErrorResponse("Invalid verification token", 401, request)
    }

    // Step 2: Parse request body
    let body: CreatePaymentIntentRequest
    try {
      body = await request.json()
    } catch {
      console.log(`${LOG_PREFIX} ERROR: Invalid JSON body`)
      return createErrorResponse("Invalid JSON request body", 400, request)
    }

    const { userId, packageId, customAmount, isChinaUser = false, returnUrl } = body

    // Step 3: Validate required parameters
    if (!userId) {
      console.log(`${LOG_PREFIX} ERROR: Missing userId`)
      return createErrorResponse("Missing required parameter: userId", 400, request)
    }

    if (!packageId) {
      console.log(`${LOG_PREFIX} ERROR: Missing packageId`)
      return createErrorResponse("Missing required parameter: packageId", 400, request)
    }

    // Step 4: Process package selection
    let amountUsd: number
    let priceInCents: number
    let displayName: string

    if (packageId === 'custom' && customAmount !== undefined) {
      // 自定义金额
      amountUsd = parseFloat(String(customAmount))
      const validation = validateRechargeAmount(amountUsd)
      if (!validation.valid) {
        return createErrorResponse(validation.error || "Invalid amount", 400, request)
      }
      priceInCents = Math.round(amountUsd * 100)
      displayName = `$${amountUsd.toFixed(2)}`
    } else if (packageId) {
      // 套餐选择
      const pkg = getRechargePackage(packageId)
      if (!pkg) {
        return createErrorResponse("Invalid package", 400, request)
      }
      amountUsd = pkg.amountUsd
      priceInCents = pkg.priceInCents
      displayName = pkg.displayName
    } else {
      return createErrorResponse("Please select a package or enter a custom amount", 400, request)
    }

    const stripe = getStripeInstance()

    // Step 5: Configure payment currency and methods
    let paymentCurrency: 'usd' | 'cny'
    let paymentAmountCents: number
    let paymentMethodTypes: ("card" | "alipay" | "wechat_pay")[]
    let exchangeRate = 1

    if (isChinaUser) {
      // 中国用户：USD 转 CNY（使用实时汇率）
      paymentCurrency = 'cny'
      exchangeRate = await getUsdToCnyRate()
      const amountCny = amountUsd * exchangeRate
      paymentAmountCents = Math.round(amountCny * 100) // 分
      paymentMethodTypes = ["alipay", "wechat_pay", "card"]
    } else {
      // 其他用户：直接使用 USD
      paymentCurrency = 'usd'
      paymentAmountCents = priceInCents
      paymentMethodTypes = ["card"]
    }

    console.log(`${LOG_PREFIX} User ${userId}, amount: $${amountUsd} (${paymentCurrency.toUpperCase()} ${(paymentAmountCents / 100).toFixed(2)}), exchange rate: ${exchangeRate}, payment methods: ${paymentMethodTypes.join(', ')}`)

    // Step 6: Create PaymentIntent
    const paymentIntentParams: Parameters<typeof stripe.paymentIntents.create>[0] = {
      amount: paymentAmountCents,
      currency: paymentCurrency,
      payment_method_types: paymentMethodTypes,
      metadata: {
        user_id: userId,
        amount_usd: amountUsd.toString(),
        account_type: 'unified',
        package_id: packageId,
        original_currency: paymentCurrency,
        exchange_rate: exchangeRate.toString(),
        source: 'service_api', // 标记来源为 service API
      },
      description: `Wallet Recharge ${displayName}`,
    }

    // 微信支付需要额外配置
    if (isChinaUser) {
      paymentIntentParams.payment_method_options = {
        wechat_pay: {
          client: "web"
        }
      }
    }

    const paymentIntent = await stripe.paymentIntents.create(paymentIntentParams)

    // Step 7: Save to pending_payments table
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

      console.log(`${LOG_PREFIX} Saved to database: ${paymentIntent.id}, currency: ${paymentCurrency}, amount: ${paymentAmountDisplay}`)
    } catch (dbError) {
      console.error(`${LOG_PREFIX} Failed to save to database:`, dbError)
      await captureApiError(dbError, "/api/service/create-payment-intent", "POST")

      // 如果保存失败，取消 PaymentIntent
      try {
        await stripe.paymentIntents.cancel(paymentIntent.id)
      } catch (cancelError) {
        console.error(`${LOG_PREFIX} Failed to cancel:`, cancelError)
      }

      return createErrorResponse("Failed to create payment record", 500, request)
    }

    console.log(`${LOG_PREFIX} Created ${paymentIntent.id} for user ${userId}: $${amountUsd} (${paymentCurrency.toUpperCase()} ${paymentAmountDisplay})`)

    // Step 8: Return success response
    const response: CreatePaymentIntentResponse = {
      success: true,
      clientSecret: paymentIntent.client_secret!,
      paymentIntentId: paymentIntent.id,
      amountUsd,
      paymentCurrency,
      paymentAmount: paymentAmountDisplay,
      paymentMethods: paymentMethodTypes,
    }

    console.log(`${LOG_PREFIX} === SUCCESS ===`)
    return createCorsResponse(response, {}, request)

  } catch (error: unknown) {
    console.error(`${LOG_PREFIX} === ERROR ===`, error)
    await captureApiError(error, "/api/service/create-payment-intent", "POST")

    return createErrorResponse(
      error instanceof Error ? error.message : "Internal server error",
      500,
      request
    )
  }
}
