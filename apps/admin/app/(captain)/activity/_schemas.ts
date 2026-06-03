import { z } from "zod"

/* ------- 玩家礼品码 ------- */
export const CreateGiftCodeSchema = z.object({
  credits: z.coerce.number().positive("积分必须大于 0"),
  maxUses: z.coerce.number().int().positive("最大使用次数必须大于 0"),
  expiresInDays: z.coerce.number().int().min(0).max(3650).default(0),
})

export const DeactivateGiftCodeSchema = z.object({
  id: z.string().min(1, "缺少 Gift Code ID"),
})

export const ReactivateGiftCodeSchema = z.object({
  id: z.string().min(1, "缺少 Gift Code ID"),
})

export const UpdateGiftCodeSchema = z.object({
  id: z.string().min(1, "缺少 Gift Code ID"),
  credits: z.coerce.number().positive("积分必须大于 0"),
  maxUses: z.coerce.number().int().positive("最大使用次数必须大于 0"),
  // -1 = 保持过期时间不变；0 = 永不过期；>0 = 从现在起 N 天后过期
  expiresInDays: z.coerce.number().int().min(-1).max(3650).default(-1),
})

export const ListGiftCodeRedemptionsSchema = z.object({
  giftCodeId: z.string().min(1),
})

/* ------- 开发者礼品类型 ------- */
export const GiftTypeEnum = z.enum(["balance", "credits", "features"])

const claimConditionSchema = z
  .object({
    min_account_age: z.coerce.number().int().nonnegative().optional(),
    valid_from: z.string().optional(),
    valid_until: z.string().optional(),
    targeted_user_id: z.string().optional(),
    maximum_claims: z.coerce.number().int().positive().optional(),
  })
  .default({})

export const CreateDeveloperGiftTypeSchema = z.object({
  name: z.string().min(1, "内部名称不能为空").max(100),
  displayName: z.string().min(1, "显示名称不能为空").max(2000),
  description: z.string().max(20000).nullable().optional(),
  giftType: GiftTypeEnum,
  amount: z.coerce.number().nonnegative("金额不能为负").default(0),
  autoClaim: z.boolean().default(false),
  isActive: z.boolean().default(true),
  claimCondition: claimConditionSchema,
})

export const UpdateDeveloperGiftTypeSchema =
  CreateDeveloperGiftTypeSchema.extend({
    id: z.string().min(1),
  })

export const DeleteDeveloperGiftTypeSchema = z.object({
  id: z.string().min(1),
})

/* ------- 充值活动 ------- */
export const PromotionTypeEnum = z.enum([
  "first_recharge",
  "cumulative",
  "time_limited",
  "special",
])

export const CreateRechargePromotionSchema = z
  .object({
    name: z.string().min(1, "活动名称不能为空").max(100),
    displayName: z.string().min(1, "显示名称不能为空").max(2000),
    description: z.string().max(20000).nullable().optional(),
    promotionType: PromotionTypeEnum,
    discountRate: z.coerce.number().min(0).max(1).nullable().optional(),
    discountAmount: z.coerce.number().nonnegative().nullable().optional(),
    maxDiscount: z.coerce.number().nonnegative().nullable().optional(),
    minAmount: z.coerce.number().nonnegative().nullable().optional(),
    isActive: z.boolean().default(true),
    validFrom: z.string().nullable().optional(),
    validUntil: z.string().nullable().optional(),
  })
  .refine((v) => (v.discountRate ?? null) !== null || (v.discountAmount ?? null) !== null, {
    message: "折扣率和固定优惠金额至少需要设置一个",
    path: ["discountRate"],
  })

export const UpdateRechargePromotionSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1).max(100),
    displayName: z.string().min(1).max(2000),
    description: z.string().max(20000).nullable().optional(),
    promotionType: PromotionTypeEnum,
    discountRate: z.coerce.number().min(0).max(1).nullable().optional(),
    discountAmount: z.coerce.number().nonnegative().nullable().optional(),
    maxDiscount: z.coerce.number().nonnegative().nullable().optional(),
    minAmount: z.coerce.number().nonnegative().nullable().optional(),
    isActive: z.boolean().default(true),
    validFrom: z.string().nullable().optional(),
    validUntil: z.string().nullable().optional(),
  })
  .refine((v) => (v.discountRate ?? null) !== null || (v.discountAmount ?? null) !== null, {
    message: "折扣率和固定优惠金额至少需要设置一个",
    path: ["discountRate"],
  })

export const TogglePromotionSchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean(),
})

export const DeletePromotionSchema = z.object({
  id: z.string().min(1),
})

export type CreateGiftCodeInput = z.infer<typeof CreateGiftCodeSchema>
export type DeactivateGiftCodeInput = z.infer<typeof DeactivateGiftCodeSchema>
export type ReactivateGiftCodeInput = z.infer<typeof ReactivateGiftCodeSchema>
export type UpdateGiftCodeInput = z.infer<typeof UpdateGiftCodeSchema>
export type ListGiftCodeRedemptionsInput = z.infer<
  typeof ListGiftCodeRedemptionsSchema
>
export type CreateDeveloperGiftTypeInput = z.infer<
  typeof CreateDeveloperGiftTypeSchema
>
export type UpdateDeveloperGiftTypeInput = z.infer<
  typeof UpdateDeveloperGiftTypeSchema
>
export type DeleteDeveloperGiftTypeInput = z.infer<
  typeof DeleteDeveloperGiftTypeSchema
>
export type CreateRechargePromotionInput = z.infer<
  typeof CreateRechargePromotionSchema
>
export type UpdateRechargePromotionInput = z.infer<
  typeof UpdateRechargePromotionSchema
>
export type TogglePromotionInput = z.infer<typeof TogglePromotionSchema>
export type DeletePromotionInput = z.infer<typeof DeletePromotionSchema>
