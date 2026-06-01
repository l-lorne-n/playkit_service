import { z } from "zod"

export const RedeemGiftSchema = z.object({
  giftName: z.string().min(1, "缺少礼包名称"),
})

export const StripeCheckoutSchema = z.object({
  amountUsd: z.coerce.number().positive("金额必须大于 0").max(10000),
})

export const GiftCodeSchema = z.object({
  code: z.string().trim().min(1, "请输入兑换码"),
})

export type RedeemGiftInput = z.infer<typeof RedeemGiftSchema>
export type StripeCheckoutInput = z.infer<typeof StripeCheckoutSchema>
export type GiftCodeInput = z.infer<typeof GiftCodeSchema>
