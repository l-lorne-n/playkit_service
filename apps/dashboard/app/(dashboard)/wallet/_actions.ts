"use server"

import { revalidatePath } from "next/cache"
import { claimGiftForUser, redeemGiftCode } from "@playkit/db"
import {
  fail,
  isActor,
  ok,
  requireActorPlatformRole,
  validate,
  writeAudit,
  type ActionResult,
} from "@playkit/console/server"
import {
  GiftCodeSchema,
  RedeemGiftSchema,
  StripeCheckoutSchema,
  type GiftCodeInput,
  type RedeemGiftInput,
  type StripeCheckoutInput,
} from "./_schemas"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

function revalidate() {
  revalidatePath("/wallet")
}

export async function redeemDeveloperGiftAction(
  input: RedeemGiftInput,
): Promise<ActionResult<{ amountUsd: number; giftName: string }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(RedeemGiftSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const result = await claimGiftForUser(actor.userId, data.giftName, false)
    if (!result.success) {
      return fail("INTERNAL", result.message ?? "领取失败")
    }
    await writeAudit(actor, {
      action: "wallet_developer_gift_claim",
      targetType: "developer_gift",
      targetId: data.giftName,
      details: { amountUsd: result.amount ?? 0 },
    })
    revalidate()
    return ok({
      amountUsd: result.amount ?? 0,
      giftName: result.giftName ?? data.giftName,
    })
  } catch (err) {
    console.error("[ACTION] redeemDeveloperGiftAction failed", err)
    return fail("INTERNAL", "领取礼包失败")
  }
}

export async function redeemGiftCodeAction(
  input: GiftCodeInput,
): Promise<ActionResult<{ amountUsd: number }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(GiftCodeSchema, input)
  if (!parsed.ok) return parsed

  // 兑换码大小写不敏感：与库内存储保持一致（大写、去空格）
  const code = parsed.data.code.trim().toUpperCase()

  try {
    const result = await redeemGiftCode(code, actor.userId)
    if (!result.success) {
      return fail("INTERNAL", result.message ?? "兑换失败")
    }
    await writeAudit(actor, {
      action: "wallet_gift_code_redeem",
      targetType: "gift_code",
      targetId: code,
      details: { amountUsd: result.amountUsd ?? 0 },
    })
    revalidate()
    return ok({ amountUsd: result.amountUsd ?? 0 })
  } catch (err) {
    console.error("[ACTION] redeemGiftCodeAction failed", err)
    return fail("INTERNAL", "兑换失败")
  }
}

/**
 * 返回给客户端 Stripe Checkout 的跳转 URL。
 *
 * 这里不走新实现 —— 直接代理到旧 REST 端点 `/api/stripe/create-checkout-session`。
 * 这样保持向前兼容（现有 SDK 和玩家端仍用该端点），而 Server Action 只是为 UI
 * 收敛调用形态。
 */
export async function createStripeCheckoutAction(
  input: StripeCheckoutInput,
): Promise<ActionResult<{ url: string }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(StripeCheckoutSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:15601"
    const res = await fetch(`${baseUrl}/api/stripe/create-checkout-session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        amountUsd: data.amountUsd,
        userId: actor.userId,
      }),
    })
    if (!res.ok) {
      const text = await res.text().catch(() => "")
      return fail("INTERNAL", text || "Stripe 创建会话失败")
    }
    const payload = (await res.json().catch(() => ({}))) as { url?: string }
    if (!payload.url) return fail("INTERNAL", "未获取 Stripe 跳转 URL")

    await writeAudit(actor, {
      action: "wallet_recharge_checkout",
      targetType: "wallet",
      targetId: actor.userId,
      details: { amountUsd: data.amountUsd },
    })
    return ok({ url: payload.url })
  } catch (err) {
    console.error("[ACTION] createStripeCheckoutAction failed", err)
    return fail("INTERNAL", "Stripe 创建会话失败")
  }
}
