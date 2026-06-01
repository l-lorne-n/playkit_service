/**
 * Stripe Webhook — 充值入账入口
 * POST /api/stripe/webhook
 *
 * Stripe 在 api.playkit.ai 配置的 endpoint 指向这里。验签后把事件交给
 * @playkit/db 的 processStripeWebhookEvent 统一入账（含幂等抢占）。
 *
 * 部署注意：Stripe 的 webhook 签名密钥是「按 endpoint」分配的——本路由读取
 * 的 STRIPE_WEBHOOK_SECRET 必须是 api.playkit.ai 这个 endpoint 自己的签名密钥，
 * 与其他 endpoint（如旧的 apps/webhook）的密钥不通用，否则会一律验签失败(400)。
 */
import { type NextRequest, NextResponse } from "next/server"
import { getStripeInstance } from "@/lib/stripe"
import { processStripeWebhookEvent } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// 必须读取原始请求体做签名校验，且每次都要实时执行（不可缓存/预渲染）。
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  const signature = req.headers.get("stripe-signature")
  if (!signature) {
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.WEBHOOK_NO_SIGNATURE), code: ERROR_CODES.WEBHOOK_NO_SIGNATURE },
      { status: 400 },
    )
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
  if (!webhookSecret) {
    console.error("[STRIPE WEBHOOK] STRIPE_WEBHOOK_SECRET is not set")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.WEBHOOK_SECRET_NOT_CONFIGURED), code: ERROR_CODES.WEBHOOK_SECRET_NOT_CONFIGURED },
      { status: 500 },
    )
  }

  const stripe = getStripeInstance()

  // 原始 body（字符串）用于验签——不要解析。
  const body = await req.text()

  let event
  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
  } catch (err) {
    console.error("[STRIPE WEBHOOK] Signature verification failed:", err)
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.WEBHOOK_INVALID_SIGNATURE), code: ERROR_CODES.WEBHOOK_INVALID_SIGNATURE },
      { status: 400 },
    )
  }

  try {
    await processStripeWebhookEvent(event, {
      resolvePaymentMethod: async (paymentIntentId: string) => {
        try {
          const pi = await stripe.paymentIntents.retrieve(paymentIntentId)
          return (
            (pi as any).payment_method_details?.type ||
            pi.payment_method_types?.[0] ||
            "card"
          )
        } catch {
          return "stripe"
        }
      },
    })
    return NextResponse.json({ received: true })
  } catch (error) {
    // 入账失败：返回 500 让 Stripe 重试（pending_payment 已回滚为 pending）。
    console.error("[STRIPE WEBHOOK] Processing failed:", error)
    await captureApiError(error, "/api/stripe/webhook", "POST", {
      eventType: (event as any)?.type,
    })
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.WEBHOOK_PROCESSING_FAILED), code: ERROR_CODES.WEBHOOK_PROCESSING_FAILED },
      { status: 500 },
    )
  }
}
