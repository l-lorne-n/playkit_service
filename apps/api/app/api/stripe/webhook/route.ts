import { type NextRequest, NextResponse } from "next/server"
import { headers } from "next/headers"
import { getStripeInstance } from "@/lib/stripe"
import { rechargeDeveloperAccount, recordPromotionClaim } from "@playkit/db"
import { createPlayerRechargeRecord } from "@playkit/db"
import { rechargeWallet } from "@playkit/db"
import { db } from "@playkit/db"
import { sql } from "drizzle-orm"
import { pending_payments, developer_recharge_records, pending_model_unlocks } from "@playkit/db/schema"
import { eq, and, desc } from "drizzle-orm"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { completeModelUnlock, failPendingUnlock } from "@playkit/db"

// 处理支付的通用函数
async function processPayment(
  payment: any,
  sessionOrPaymentId: string,
  paymentIntentId: string | null,
  paymentMethod: string
) {
  const {
    user_id: userId,
    account_type: accountType,
    currency,
    amount,
    credits_granted: creditsGranted,
    promotion_id: promotionId,
    original_amount: originalAmount,
    discount_amount: discountAmount,
    player_token: playerToken
  } = payment

  console.log(`Processing ${accountType} payment for user ${userId}: ${currency.toUpperCase()} ${amount}, ${creditsGranted} credits`)

  // 统一钱包充值（新版本）
  if (accountType === 'unified') {
    const amountUsd = payment.amount_usd || amount  // 优先使用amount_usd字段

    await rechargeWallet(userId, Number(amountUsd), {
      paymentMethod,
      paymentId: sessionOrPaymentId,
      paymentIntent: paymentIntentId || undefined,
      stripeCurrency: currency,
      stripeAmount: Number(amount),
      description: `Stripe recharge $${amountUsd}`
    })

    console.log(`✅ Successfully processed unified wallet recharge for user ${userId}: $${amountUsd} via ${paymentMethod}`)
  } else if (accountType === 'player') {
    // 玩家充值逻辑
    const currencySymbol = currency === 'cny' ? '¥' : '$'

    await createPlayerRechargeRecord(
      userId,
      amount,
      currency,
      creditsGranted,
      paymentMethod,
      sessionOrPaymentId,
      paymentIntentId,
      playerToken,
      promotionId,
      originalAmount,
      discountAmount
    )

    console.log(`✅ Successfully processed player recharge for user ${userId}: ${currencySymbol}${amount} (${currency.toUpperCase()}), ${creditsGranted} Credits via ${paymentMethod}`)
  } else {
    // 开发者充值逻辑
    await rechargeDeveloperAccount(
      userId,
      creditsGranted,
      promotionId ? `Stripe在线充值 (使用优惠)` : `Stripe在线充值`,
      paymentMethod,
      sessionOrPaymentId,
      paymentIntentId
    )

    console.log(`✅ Successfully processed developer recharge for user ${userId}: ¥${creditsGranted} to developer account via ${paymentMethod}`)

    // 如果使用了充值活动，记录使用
    // 注意：promotionId 可能是空字符串，discountAmount 可能为 0
    const hasPromotion = promotionId && promotionId.trim() !== ''
    console.log(`[PROMOTION] Checking promotion claim - promotionId: "${promotionId}", hasPromotion: ${hasPromotion}, originalAmount: ${originalAmount}, discountAmount: ${discountAmount}`)
    if (hasPromotion && originalAmount != null && discountAmount != null) {
      try {
        const rechargeRecords = await db
          .select({ id: developer_recharge_records.id })
          .from(developer_recharge_records)
          .where(
            and(
              eq(developer_recharge_records.user_id, userId),
              eq(developer_recharge_records.payment_id, sessionOrPaymentId)
            )
          )
          .orderBy(desc(developer_recharge_records.created_at))
          .limit(1)

        const rechargeRecordId = rechargeRecords.length > 0 ? rechargeRecords[0].id : null
        console.log(`[PROMOTION] Found recharge record: ${rechargeRecordId}`)

        await recordPromotionClaim(
          promotionId,
          userId,
          rechargeRecordId,
          Number(originalAmount),
          Number(discountAmount),
          Number(amount)
        )

        console.log(`✅ Successfully recorded promotion claim for user ${userId}: promotion ${promotionId}, discount ¥${discountAmount}`)
      } catch (promotionError) {
        console.error("❌ Error recording promotion claim:", promotionError)
      }
    } else {
      console.log(`[PROMOTION] Skipping promotion claim - conditions not met`)
    }
  }

  // 标记支付为已完成
  await db
    .update(pending_payments)
    .set({
      status: 'completed',
      completed_at: new Date().toISOString()
    })
    .where(eq(pending_payments.id, payment.id))

  console.log(`✅ Payment marked as completed: ${sessionOrPaymentId}`)
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.text()
    const headersList = await headers()
    const signature = headersList.get("stripe-signature")

    if (!signature) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.WEBHOOK_NO_SIGNATURE), code: ERROR_CODES.WEBHOOK_NO_SIGNATURE }, { status: 400 })
    }

    const stripe = getStripeInstance()
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

    if (!webhookSecret) {
      console.error("STRIPE_WEBHOOK_SECRET is not set")
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.WEBHOOK_SECRET_NOT_CONFIGURED), code: ERROR_CODES.WEBHOOK_SECRET_NOT_CONFIGURED }, { status: 500 })
    }

    let event
    try {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
    } catch (err) {
      console.error("Webhook signature verification failed:", err)
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.WEBHOOK_INVALID_SIGNATURE), code: ERROR_CODES.WEBHOOK_INVALID_SIGNATURE }, { status: 400 })
    }

    console.log("Received webhook event:", event.type)

    // 处理 Checkout Session 完成事件（传统 Checkout 方式）
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as any
      const sessionId = session.id

      // 获取实际使用的支付方式
      // Checkout Session 完成后需要从关联的 PaymentIntent 获取实际支付方式
      let paymentMethod = 'stripe'
      if (session.payment_intent) {
        try {
          const stripe = getStripeInstance()
          const paymentIntent = await stripe.paymentIntents.retrieve(session.payment_intent)
          paymentMethod = (paymentIntent as any).payment_method_details?.type ||
                          paymentIntent.payment_method_types?.[0] ||
                          'card'
        } catch (e) {
          console.warn('Failed to retrieve payment intent details:', e)
          paymentMethod = session.payment_method_types?.[0] || 'stripe'
        }
      }

      console.log(`Processing webhook for session: ${sessionId}, payment method: ${paymentMethod}`)

      // Check if this is a model unlock payment
      const paymentType = session.metadata?.type
      if (paymentType === 'model_unlock') {
        try {
          console.log(`[MODEL-UNLOCK WEBHOOK] Processing model unlock for session: ${sessionId}`)
          
          const result = await completeModelUnlock(sessionId, session.payment_intent)
          
          if (result.success) {
            console.log(`✅ Successfully processed model unlock for session ${sessionId}`)
          } else {
            console.error(`❌ Model unlock failed: ${result.error}`)
            // Don't fail the webhook - the unlock may have already been processed
          }
          
          return NextResponse.json({ received: true })
        } catch (unlockError) {
          console.error("❌ Error processing model unlock:", unlockError)
          await captureApiError(unlockError, "/api/stripe/webhook", "POST", { 
            sessionId, 
            eventType: "checkout.session.completed",
            paymentType: "model_unlock"
          })
          
          // Mark as failed
          try {
            await failPendingUnlock(sessionId)
          } catch (e) {
            console.error("Failed to mark unlock as failed:", e)
          }
          
          return NextResponse.json({ error: "Model unlock processing failed" }, { status: 500 })
        }
      }

      // Regular payment processing
      try {
        // 🔒 从数据库查询支付信息（而不是依赖metadata）
        const payments = await db
          .select()
          .from(pending_payments)
          .where(
            and(
              eq(pending_payments.session_id, sessionId),
              eq(pending_payments.status, 'pending')
            )
          )

        if (payments.length === 0) {
          console.warn(`Payment not found or already processed: ${sessionId}`)
          // 返回成功以防止Stripe重试
          return NextResponse.json({ received: true })
        }

        const payment = payments[0]
        await processPayment(payment, sessionId, session.payment_intent, paymentMethod)
      } catch (dbError) {
        console.error("❌ Database error processing payment:", dbError)
        await captureApiError(dbError, "/api/stripe/webhook", "POST", { sessionId, eventType: "checkout.session.completed" })
        try {
          await db
            .update(pending_payments)
            .set({ status: 'failed' })
            .where(eq(pending_payments.session_id, sessionId))
        } catch (updateError) {
          console.error("Failed to update payment status:", updateError)
        }
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.DATABASE_ERROR), code: ERROR_CODES.DATABASE_ERROR }, { status: 500 })
      }
    }

    // 处理 PaymentIntent 成功事件（嵌入式支付方式）
    if (event.type === "payment_intent.succeeded") {
      const paymentIntent = event.data.object as any
      const paymentIntentId = paymentIntent.id
      // 使用实际支付方式，而不是配置的支付方式列表
      const paymentMethodType = paymentIntent.payment_method_details?.type ||
                                paymentIntent.charges?.data?.[0]?.payment_method_details?.type ||
                                'card'

      console.log(`Processing webhook for payment intent: ${paymentIntentId}, payment method: ${paymentMethodType}`)

      try {
        // 从数据库查询支付信息（使用 session_id 或 payment_intent 字段）
        const payments = await db
          .select()
          .from(pending_payments)
          .where(
            and(
              sql`(${pending_payments.session_id} = ${paymentIntentId} OR ${pending_payments.payment_intent} = ${paymentIntentId})`,
              eq(pending_payments.status, 'pending')
            )
          )

        if (payments.length === 0) {
          console.warn(`Payment not found or already processed: ${paymentIntentId}`)
          return NextResponse.json({ received: true })
        }

        const payment = payments[0]
        await processPayment(payment, paymentIntentId, paymentIntentId, paymentMethodType)
      } catch (dbError) {
        console.error("❌ Database error processing payment intent:", dbError)
        await captureApiError(dbError, "/api/stripe/webhook", "POST", { paymentIntentId, eventType: "payment_intent.succeeded" })
        try {
          await db
            .update(pending_payments)
            .set({ status: 'failed' })
            .where(
              sql`(${pending_payments.session_id} = ${paymentIntentId} OR ${pending_payments.payment_intent} = ${paymentIntentId})`
            )
        } catch (updateError) {
          console.error("Failed to update payment status:", updateError)
        }
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.DATABASE_ERROR), code: ERROR_CODES.DATABASE_ERROR }, { status: 500 })
      }
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error("Webhook error:", error)
    await captureApiError(error, "/api/stripe/webhook", "POST")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.WEBHOOK_PROCESSING_FAILED), code: ERROR_CODES.WEBHOOK_PROCESSING_FAILED }, { status: 500 })
  }
}
