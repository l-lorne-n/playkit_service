/**
 * Stripe webhook 事件处理（充值入账的唯一可信路径）。
 *
 * 这里集中实现「把一笔已支付的 pending_payments 入账到钱包/账户」的逻辑，
 * 供任何接收 Stripe webhook 的入口（apps/api 的 /api/stripe/webhook 路由等）复用，
 * 避免入账逻辑出现多份副本而漂移。
 *
 * 幂等性：Stripe 会重复投递、并在非 2xx 时重试同一事件。入账前用一条
 * 条件 UPDATE 原子地把 pending_payment 从 'pending' 抢占为 'completed'：
 * 只有真正翻转该行的那次调用才会继续入账，重复投递拿不到行 → 直接当作已处理。
 * 若入账过程抛错，则把状态回滚为 'pending'（而非 'failed'），让 Stripe 重试时
 * 仍能重新抢占该行——避免一次性错误导致充值永久丢失。
 */
import { eq, and, desc, sql as drizzleSql } from "drizzle-orm"
import { db } from "../drizzle"
import { pending_payments, developer_recharge_records } from "../schema/schema"
import { rechargeWallet } from "./unified-wallet"
import { createPlayerRechargeRecord } from "./player-billing"
import { rechargeDeveloperAccount, recordPromotionClaim } from "./developer-billing"
import type { Currency } from "../lib/currency-config"

/** 结构化的 Stripe.Event（避免在 @playkit/db 中直接依赖 stripe 类型）。 */
type StripeEventLike = { type: string; data: { object: any } }

type ProcessOptions = {
  /**
   * 给定 paymentIntentId 返回真实支付方式（card / alipay / wechat_pay…）。
   * 由调用方注入，使本模块不直接依赖 stripe 实例。
   */
  resolvePaymentMethod?: (paymentIntentId: string) => Promise<string>
}

type PendingPaymentRow = typeof pending_payments.$inferSelect

/**
 * 实际入账：按 account_type 分流。**不**更新 pending_payments 状态——
 * 状态已由调用处的原子抢占设为 'completed'。
 */
async function creditPayment(
  payment: PendingPaymentRow,
  sessionOrPaymentId: string,
  paymentIntentId: string | null,
  paymentMethod: string,
): Promise<void> {
  const {
    user_id: walletOwnerId,
    account_type: accountType,
    currency,
    amount,
    credits_granted: creditsGranted,
    promotion_id: promotionId,
    original_amount: originalAmount,
    discount_amount: discountAmount,
    player_token: playerToken,
  } = payment

  if (accountType === "unified") {
    const amountUsd = payment.amount_usd ?? amount
    await rechargeWallet(walletOwnerId, Number(amountUsd), {
      paymentMethod,
      paymentId: sessionOrPaymentId,
      paymentIntent: paymentIntentId || undefined,
      stripeCurrency: currency,
      stripeAmount: Number(amount),
      description: `Stripe recharge $${amountUsd}`,
    })
    return
  }

  if (accountType === "player") {
    await createPlayerRechargeRecord(
      walletOwnerId,
      Number(amount),
      currency as Currency,
      Number(creditsGranted ?? 0),
      paymentMethod,
      sessionOrPaymentId,
      paymentIntentId,
      playerToken,
      promotionId,
      originalAmount != null ? Number(originalAmount) : null,
      discountAmount != null ? Number(discountAmount) : 0,
    )
    return
  }

  // developer 账户充值（旧路径，保留兼容）
  await rechargeDeveloperAccount(
    walletOwnerId,
    Number(creditsGranted ?? 0),
    promotionId ? `Stripe在线充值 (使用优惠)` : `Stripe在线充值`,
    paymentMethod,
    sessionOrPaymentId,
    paymentIntentId,
  )

  const hasPromotion = !!promotionId && promotionId.trim() !== ""
  if (hasPromotion && originalAmount != null && discountAmount != null) {
    try {
      const records = await db
        .select({ id: developer_recharge_records.id })
        .from(developer_recharge_records)
        .where(
          and(
            eq(developer_recharge_records.user_id, walletOwnerId),
            eq(developer_recharge_records.payment_id, sessionOrPaymentId),
          ),
        )
        .orderBy(desc(developer_recharge_records.created_at))
        .limit(1)
      const rechargeRecordId = records.length > 0 ? records[0].id : null
      await recordPromotionClaim(
        promotionId!,
        walletOwnerId,
        rechargeRecordId,
        Number(originalAmount),
        Number(discountAmount),
        Number(amount),
      )
    } catch (promotionError) {
      console.error("[STRIPE WEBHOOK] Failed to record promotion claim:", promotionError)
    }
  }
}

/**
 * 原子抢占一笔仍为 'pending' 的 pending_payment 并入账。
 *
 * @returns "credited"（本次完成入账） | "noop"（无匹配行/已处理，幂等忽略）
 * @throws 入账失败时抛出（已将该行回滚为 'pending'，调用方应返回非 2xx 让 Stripe 重试）
 */
async function claimAndCredit(
  matchCondition: ReturnType<typeof eq> | ReturnType<typeof drizzleSql>,
  sessionOrPaymentId: string,
  paymentIntentId: string | null,
  paymentMethod: string,
): Promise<"credited" | "noop"> {
  // 原子抢占：仅当当前状态为 pending 时翻转为 completed，并取回该行。
  const claimed = await db
    .update(pending_payments)
    .set({ status: "completed", completed_at: new Date().toISOString() })
    .where(and(matchCondition as any, eq(pending_payments.status, "pending")))
    .returning()

  if (claimed.length === 0) {
    // 没有可抢占的行：要么不存在，要么已被处理（含重复投递）→ 幂等忽略。
    return "noop"
  }

  const payment = claimed[0]
  try {
    await creditPayment(payment, sessionOrPaymentId, paymentIntentId, paymentMethod)
    return "credited"
  } catch (err) {
    // 入账失败 → 回滚抢占，让 Stripe 重试时仍能重新抢占该行（切勿标记 failed）。
    try {
      await db
        .update(pending_payments)
        .set({ status: "pending", completed_at: null })
        .where(eq(pending_payments.id, payment.id))
    } catch (revertErr) {
      console.error("[STRIPE WEBHOOK] Failed to revert claim:", revertErr)
    }
    throw err
  }
}

/**
 * 处理一个已验签的 Stripe 事件。当前支持：
 * - checkout.session.completed
 * - payment_intent.succeeded
 *
 * @returns { handled } 是否为受支持并已处理的事件类型
 */
export async function processStripeWebhookEvent(
  event: StripeEventLike,
  options: ProcessOptions = {},
): Promise<{ handled: boolean }> {
  if (event.type === "checkout.session.completed") {
    const session = event.data.object
    const sessionId: string = session.id

    // 旧的 model_unlock 订阅：功能已下线，回 200 但不入账。
    if (session.metadata?.type === "model_unlock") {
      return { handled: true }
    }

    let paymentMethod = "stripe"
    if (session.payment_intent && options.resolvePaymentMethod) {
      paymentMethod =
        (await options.resolvePaymentMethod(session.payment_intent)) ||
        session.payment_method_types?.[0] ||
        "stripe"
    } else {
      paymentMethod = session.payment_method_types?.[0] || "stripe"
    }

    await claimAndCredit(
      eq(pending_payments.session_id, sessionId),
      sessionId,
      session.payment_intent ?? null,
      paymentMethod,
    )
    return { handled: true }
  }

  if (event.type === "payment_intent.succeeded") {
    const paymentIntent = event.data.object
    const paymentIntentId: string = paymentIntent.id
    const paymentMethod =
      paymentIntent.payment_method_details?.type ||
      paymentIntent.charges?.data?.[0]?.payment_method_details?.type ||
      "card"

    await claimAndCredit(
      drizzleSql`(${pending_payments.session_id} = ${paymentIntentId} OR ${pending_payments.payment_intent} = ${paymentIntentId})`,
      paymentIntentId,
      paymentIntentId,
      paymentMethod,
    )
    return { handled: true }
  }

  return { handled: false }
}
