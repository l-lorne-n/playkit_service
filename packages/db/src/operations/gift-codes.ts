/**
 * 礼品码相关功能
 *
 * 已迁移到 unified_wallet 系统
 * redeemGiftCode 现在使用 rechargeWallet 添加余额
 *
 * 注意：迁移后礼品码的 credits 字段直接以 USD 为单位（1:1）
 */
import { eq, and, desc, sql as drizzleSql } from "drizzle-orm"
import { db } from "../drizzle"
import { gift_codes, gift_code_redemptions } from "../schema/schema"
import { generateGiftCode } from "./utils"
import { GiftCode, GiftCodeRedemption } from "../types"
import { rechargeWallet } from "./unified-wallet"

// Gift Code functions
export async function createGiftCode(
  credits: number,
  maxUses: number,
  createdBy: string,
  expiresAt?: string,
): Promise<GiftCode> {
  let code: string
  let attempts = 0
  const maxAttempts = 10

  // Generate unique code
  do {
    code = generateGiftCode()
    attempts++

    const existingCode = await db
      .select({ id: gift_codes.id })
      .from(gift_codes)
      .where(eq(gift_codes.code, code))

    if (existingCode.length === 0) {
      break
    }

    if (attempts >= maxAttempts) {
      throw new Error("Failed to generate unique gift code")
    }
  } while (true)

  const giftCodeResult = await db
    .insert(gift_codes)
    .values({
      code,
      credits: credits.toString(),
      max_uses: maxUses,
      created_by: createdBy,
      expires_at: expiresAt || null,
    })
    .returning()

  const giftCode = giftCodeResult[0] as GiftCode


  return giftCode
}

/**
 * 兑换礼品码
 * 已迁移：使用 unified_wallet 添加余额
 *
 * 迁移后礼品码的 credits 字段直接以 USD 为单位（1:1）
 */
export async function redeemGiftCode(
  code: string,
  userId: string,
): Promise<{ success: boolean; message: string; amountUsd?: number }> {
  console.log("[DATABASE] Attempting to redeem gift code:", code, "for user:", userId)

  // Check if gift code exists and is valid
  const giftCodeResult = await db
    .select()
    .from(gift_codes)
    .where(
      and(
        eq(gift_codes.code, code),
        eq(gift_codes.is_active, true),
        drizzleSql`(${gift_codes.expires_at} IS NULL OR ${gift_codes.expires_at} > NOW())`
      )
    )

  const giftCode = giftCodeResult[0]

  if (!giftCode) {
    return { success: false, message: "Invalid or expired gift code" }
  }

  // Check if user has already redeemed this code
  const existingRedemption = await db
    .select()
    .from(gift_code_redemptions)
    .where(
      and(
        eq(gift_code_redemptions.gift_code_id, giftCode.id),
        eq(gift_code_redemptions.user_id, userId)
      )
    )

  if (existingRedemption.length > 0) {
    return { success: false, message: "You have already redeemed this gift code" }
  }

  // Check if gift code has reached max uses
  if (giftCode.current_uses! >= giftCode.max_uses!) {
    return { success: false, message: "This gift code has been fully redeemed" }
  }

  try {
    // credits 字段直接就是 USD 金额
    const usdAmount = Number(giftCode.credits)

    // 1. 先抢占式写入兑换记录。靠 (gift_code_id, user_id) 唯一约束兜底：
    //    上面的预检查存在 TOCTOU 竞态，真正保证「每人每码只能兑换一次」的是这条插入——
    //    并发重复提交时只有一条能写入，其余被唯一约束拦下，绝不重复入账。
    let redemptionId: string
    try {
      const [row] = await db
        .insert(gift_code_redemptions)
        .values({
          gift_code_id: giftCode.id,
          user_id: userId,
          credits_received: giftCode.credits,
        })
        .returning({ id: gift_code_redemptions.id })
      redemptionId = row.id
    } catch (insertError) {
      // 23505 = unique_violation：该用户已兑换过此码。
      if ((insertError as { code?: string })?.code === "23505") {
        return { success: false, message: "You have already redeemed this gift code" }
      }
      throw insertError
    }

    // 2. 入账。失败则补偿删除刚写入的兑换记录，让用户可重试（避免「占了名额却没到账」）。
    try {
      await rechargeWallet(userId, usdAmount, {
        paymentMethod: 'gift_code',
        paymentId: giftCode.id,
        description: `Gift code redeemed: ${code} (+$${usdAmount.toFixed(2)})`,
        metadata: {
          gift_code: code,
          gift_code_id: giftCode.id,
        },
      })
    } catch (rechargeError) {
      console.error("[DATABASE] Recharge failed, rolling back redemption:", rechargeError)
      await db
        .delete(gift_code_redemptions)
        .where(eq(gift_code_redemptions.id, redemptionId))
        .catch((e) => console.error("[DATABASE] Failed to roll back redemption:", e))
      return { success: false, message: "Failed to redeem gift code. Please try again." }
    }

    // 3. 累加使用次数（非关键路径，失败不影响已入账结果）。
    try {
      await db
        .update(gift_codes)
        .set({
          current_uses: drizzleSql`${gift_codes.current_uses} + 1`,
          updated_at: drizzleSql`CURRENT_TIMESTAMP`,
        })
        .where(eq(gift_codes.id, giftCode.id))
    } catch (usageError) {
      console.error("[DATABASE] Failed to bump gift code usage count:", usageError)
    }

    console.log("[DATABASE] Gift code redeemed successfully:", code, "USD:", usdAmount.toFixed(2))

    return {
      success: true,
      message: `Successfully redeemed $${usdAmount.toFixed(2)}!`,
      amountUsd: usdAmount,
    }
  } catch (error) {
    console.error("[DATABASE] Error redeeming gift code:", error)
    return { success: false, message: "Failed to redeem gift code. Please try again." }
  }
}

export async function getGiftCodeById(giftCodeId: string): Promise<GiftCode | undefined> {
  const rows = await db
    .select()
    .from(gift_codes)
    .where(eq(gift_codes.id, giftCodeId))
    .limit(1)
  return rows[0] as GiftCode | undefined
}

export async function getGiftCodes(createdBy?: string): Promise<GiftCode[]> {
  if (createdBy) {
    return await db
      .select()
      .from(gift_codes)
      .where(eq(gift_codes.created_by, createdBy))
      .orderBy(desc(gift_codes.created_at)) as GiftCode[]
  } else {
    return await db
      .select()
      .from(gift_codes)
      .orderBy(desc(gift_codes.created_at)) as GiftCode[]
  }
}

export async function getGiftCodeRedemptions(giftCodeId?: string, userId?: string): Promise<GiftCodeRedemption[]> {
  if (giftCodeId && userId) {
    return await db
      .select()
      .from(gift_code_redemptions)
      .where(
        and(
          eq(gift_code_redemptions.gift_code_id, giftCodeId),
          eq(gift_code_redemptions.user_id, userId)
        )
      )
      .orderBy(desc(gift_code_redemptions.redeemed_at)) as GiftCodeRedemption[]
  } else if (giftCodeId) {
    return await db
      .select()
      .from(gift_code_redemptions)
      .where(eq(gift_code_redemptions.gift_code_id, giftCodeId))
      .orderBy(desc(gift_code_redemptions.redeemed_at)) as GiftCodeRedemption[]
  } else if (userId) {
    return await db
      .select({
        id: gift_code_redemptions.id,
        gift_code_id: gift_code_redemptions.gift_code_id,
        user_id: gift_code_redemptions.user_id,
        credits_received: gift_code_redemptions.credits_received,
        redeemed_at: gift_code_redemptions.redeemed_at,
        code: gift_codes.code,
        original_credits: gift_codes.credits,
      })
      .from(gift_code_redemptions)
      .innerJoin(gift_codes, eq(gift_code_redemptions.gift_code_id, gift_codes.id))
      .where(eq(gift_code_redemptions.user_id, userId))
      .orderBy(desc(gift_code_redemptions.redeemed_at)) as GiftCodeRedemption[]
  } else {
    return await db
      .select({
        id: gift_code_redemptions.id,
        gift_code_id: gift_code_redemptions.gift_code_id,
        user_id: gift_code_redemptions.user_id,
        credits_received: gift_code_redemptions.credits_received,
        redeemed_at: gift_code_redemptions.redeemed_at,
        code: gift_codes.code,
        original_credits: gift_codes.credits,
      })
      .from(gift_code_redemptions)
      .innerJoin(gift_codes, eq(gift_code_redemptions.gift_code_id, gift_codes.id))
      .orderBy(desc(gift_code_redemptions.redeemed_at)) as GiftCodeRedemption[]
  }
}

export async function deactivateGiftCode(giftCodeId: string, adminUserId: string): Promise<GiftCode> {
  const giftCodeResult = await db
    .update(gift_codes)
    .set({
      is_active: false,
      updated_at: drizzleSql`CURRENT_TIMESTAMP`,
    })
    .where(eq(gift_codes.id, giftCodeId))
    .returning()

  const giftCode = giftCodeResult[0] as GiftCode


  return giftCode
}

/**
 * 更新礼品码（积分 / 最大使用次数 / 过期时间）。
 * 不修改 code 本身与已使用次数。
 */
export async function updateGiftCode(
  giftCodeId: string,
  updates: { credits?: number; maxUses?: number; expiresAt?: string | null },
): Promise<GiftCode> {
  const set: Record<string, unknown> = {
    updated_at: drizzleSql`CURRENT_TIMESTAMP`,
  }
  if (updates.credits !== undefined) set.credits = updates.credits.toString()
  if (updates.maxUses !== undefined) set.max_uses = updates.maxUses
  if (updates.expiresAt !== undefined) set.expires_at = updates.expiresAt

  const result = await db
    .update(gift_codes)
    .set(set)
    .where(eq(gift_codes.id, giftCodeId))
    .returning()

  return result[0] as GiftCode
}

/** 重新启用一个已停用的礼品码。 */
export async function reactivateGiftCode(giftCodeId: string): Promise<GiftCode> {
  const result = await db
    .update(gift_codes)
    .set({
      is_active: true,
      updated_at: drizzleSql`CURRENT_TIMESTAMP`,
    })
    .where(eq(gift_codes.id, giftCodeId))
    .returning()

  return result[0] as GiftCode
}
