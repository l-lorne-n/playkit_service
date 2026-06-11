import type { Context } from "hono"
import { getStripeInstance } from "../lib/stripe.js"
import { rechargeDeveloperAccount, recordPromotionClaim } from "@playkit/db"
import { createPlayerRechargeRecord } from "@playkit/db"
import { rechargeWallet } from "@playkit/db"
import { db } from "@playkit/db"
import { sql } from "@playkit/db/orm"
import { pending_payments, developer_recharge_records } from "@playkit/db/schema"
import { eq, and, desc } from "@playkit/db/orm"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry-node"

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

  if (accountType === 'unified') {
    const amountUsd = payment.amount_usd || amount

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
    const currencySymbol = '$'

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
    await rechargeDeveloperAccount(
      userId,
      creditsGranted,
      promotionId ? `Stripe在线充值 (使用优惠)` : `Stripe在线充值`,
      paymentMethod,
      sessionOrPaymentId,
      paymentIntentId
    )

    console.log(`✅ Successfully processed developer recharge for user ${userId}: $${creditsGranted} to developer account via ${paymentMethod}`)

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

        console.log(`✅ Successfully recorded promotion claim for user ${userId}: promotion ${promotionId}, discount $${discountAmount}`)
      } catch (promotionError) {
        console.error("❌ Error recording promotion claim:", promotionError)
      }
    } else {
      console.log(`[PROMOTION] Skipping promotion claim - conditions not met`)
    }
  }

  console.log(`✅ Payment processed: ${sessionOrPaymentId}`)

  // 入账成功后才标记完成；若进程在入账前崩溃，行仍是 pending，
  // 租约过期后 Stripe 的重试可以重新认领补账
  await db
    .update(pending_payments)
    .set({
      status: 'completed',
      completed_at: new Date().toISOString()
    })
    .where(eq(pending_payments.id, payment.id))

  console.log(`✅ Payment marked as completed: ${sessionOrPaymentId}`)
}

/**
 * 原子认领一条待处理支付（租约模式）。
 *
 * Stripe 对同一笔支付可能同时投递 checkout.session.completed 与
 * payment_intent.succeeded（且都会重试）。先 SELECT 再处理的写法会让两个并发
 * 请求都看到 pending 而双重入账；这里用条件 UPDATE ... RETURNING 保证同一
 * 时刻只有一个请求能认领成功，其余直接 ACK。
 *
 * 认领只在 metadata 上打 claimed_at 时间戳、行保持 pending（status CHECK 约束
 * 没有 processing 状态），直到 processPayment 入账成功后才置 completed：
 * - 崩溃在入账前 → 行仍 pending，租约过期后重试可重新认领，不会丢钱
 * - 并发/重复投递 → 租约内的认领条件不满足，直接 ACK，不会双重入账
 */
async function claimPendingPayment(matchCondition: any) {
  const claimed = await db
    .update(pending_payments)
    .set({
      metadata: sql`jsonb_set(coalesce(${pending_payments.metadata}, '{}'::jsonb), '{claimed_at}', to_jsonb(now()))`
    })
    .where(and(
      matchCondition,
      eq(pending_payments.status, 'pending'),
      // 租约 5 分钟：足够单次入账完成，又短于 Stripe 的重试间隔
      sql`((${pending_payments.metadata}->>'claimed_at') IS NULL OR (${pending_payments.metadata}->>'claimed_at')::timestamptz < now() - interval '5 minutes')`
    ))
    .returning()

  return claimed.length > 0 ? claimed[0] : null
}

export async function stripeWebhook(c: Context) {
  try {
    const body = await c.req.text()
    const signature = c.req.header("stripe-signature")

    if (!signature) {
      return c.json({ error: getErrorMessage(ERROR_CODES.WEBHOOK_NO_SIGNATURE), code: ERROR_CODES.WEBHOOK_NO_SIGNATURE }, 400)
    }

    const stripe = getStripeInstance()
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

    if (!webhookSecret) {
      console.error("STRIPE_WEBHOOK_SECRET is not set")
      return c.json({ error: getErrorMessage(ERROR_CODES.WEBHOOK_SECRET_NOT_CONFIGURED), code: ERROR_CODES.WEBHOOK_SECRET_NOT_CONFIGURED }, 500)
    }

    let event
    try {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
    } catch (err) {
      console.error("Webhook signature verification failed:", err)
      return c.json({ error: getErrorMessage(ERROR_CODES.WEBHOOK_INVALID_SIGNATURE), code: ERROR_CODES.WEBHOOK_INVALID_SIGNATURE }, 400)
    }

    console.log("Received webhook event:", event.type)

    // 处理 Checkout Session 完成事件
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as any
      const sessionId = session.id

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

      // Model unlock feature retired. Acknowledge legacy webhook calls without doing any work
      // so previously-configured Stripe subscriptions continue to receive a 200 response.
      const paymentType = session.metadata?.type
      if (paymentType === 'model_unlock') {
        console.log(`[MODEL-UNLOCK WEBHOOK] Received legacy model_unlock webhook for session ${sessionId}; feature retired, no-op.`)
        return c.json({ received: true })
      }

      // Regular payment processing
      try {
        const payment = await claimPendingPayment(eq(pending_payments.session_id, sessionId))

        if (!payment) {
          console.warn(`Payment not found or already processed: ${sessionId}`)
          return c.json({ received: true })
        }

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
        return c.json({ error: getErrorMessage(ERROR_CODES.DATABASE_ERROR), code: ERROR_CODES.DATABASE_ERROR }, 500)
      }
    }

    // 处理 PaymentIntent 成功事件
    if (event.type === "payment_intent.succeeded") {
      const paymentIntent = event.data.object as any
      const paymentIntentId = paymentIntent.id
      const paymentMethodType = paymentIntent.payment_method_details?.type ||
                                paymentIntent.charges?.data?.[0]?.payment_method_details?.type ||
                                'card'

      console.log(`Processing webhook for payment intent: ${paymentIntentId}, payment method: ${paymentMethodType}`)

      try {
        const payment = await claimPendingPayment(
          sql`(${pending_payments.session_id} = ${paymentIntentId} OR ${pending_payments.payment_intent} = ${paymentIntentId})`
        )

        if (!payment) {
          console.warn(`Payment not found or already processed: ${paymentIntentId}`)
          return c.json({ received: true })
        }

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
        return c.json({ error: getErrorMessage(ERROR_CODES.DATABASE_ERROR), code: ERROR_CODES.DATABASE_ERROR }, 500)
      }
    }

    return c.json({ received: true })
  } catch (error) {
    console.error("Webhook error:", error)
    await captureApiError(error, "/api/stripe/webhook", "POST")
    return c.json({ error: getErrorMessage(ERROR_CODES.WEBHOOK_PROCESSING_FAILED), code: ERROR_CODES.WEBHOOK_PROCESSING_FAILED }, 500)
  }
}
