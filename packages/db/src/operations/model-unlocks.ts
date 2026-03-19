/**
 * Model Unlock System - Database Operations
 *
 * Manages model unlock purchases for Titles.
 * - Developers purchase model access for their Titles
 * - 80% of payment goes to developer's unified wallet
 * - 20% is platform revenue
 *
 * Uses JOIN queries for efficient data retrieval.
 */

import { db } from "../drizzle"
import {
  title_model_unlocks,
  pending_model_unlocks,
  model_provider_groups,
  titles,
  games,
} from "../schema/schema"
import { eq, and, sql, isNull, inArray } from "drizzle-orm"
import { rechargeWallet } from "./unified-wallet"

// ============================================
// Constants
// ============================================

/** Developer receives 80% of unlock price as wallet credit */
export const DEVELOPER_CREDIT_RATE = 0.8

/** Platform receives 20% as revenue */
export const PLATFORM_REVENUE_RATE = 0.2

// ============================================
// Types
// ============================================

export interface ModelUnlockInfo {
  id: string
  title_id: string
  model_group_id: string
  purchased_by: string
  purchase_price_usd: number
  wallet_credited_usd: number
  platform_revenue_usd: number
  stripe_session_id: string | null
  stripe_payment_intent: string | null
  unlocked_at: string
  created_at: string
}

export interface PendingModelUnlock {
  id: string
  title_id: string
  model_group_id: string
  user_id: string
  owner_id: string
  price_usd: number
  wallet_credit_usd: number
  platform_revenue_usd: number
  stripe_session_id: string
  stripe_payment_intent: string | null
  status: "pending" | "completed" | "failed" | "expired"
  created_at: string
  completed_at: string | null
  expires_at: string
}

export interface ModelWithUnlockStatus {
  group_id: string
  model_name: string
  model_type: string
  description: string | null
  icon: string | null
  is_active: boolean
  requires_unlock: boolean
  unlock_price_usd: number | null
  // Unlock status for a specific title
  is_unlocked: boolean
  unlocked_at: string | null
  purchased_by: string | null
}

export interface TitleUnlockSummary {
  title_id: string
  title_name: string
  owner_id: string
  total_unlocks: number
  total_spent_usd: number
  unlocks: Array<{
    model_group_id: string
    model_name: string
    unlocked_at: string
    purchase_price_usd: number
  }>
}

// ============================================
// Query Functions (with JOINs)
// ============================================

/**
 * Get all models with unlock status for a specific title
 * Uses LEFT JOIN to efficiently fetch unlock status in a single query
 */
export async function getModelsWithUnlockStatus(
  titleId: string,
  options?: {
    modelType?: "text" | "image" | "transcription" | "3d"
    onlyPaidModels?: boolean
  }
): Promise<ModelWithUnlockStatus[]> {
  const conditions = [
    eq(model_provider_groups.is_active, true),
    isNull(model_provider_groups.deleted_at),
  ]

  if (options?.modelType) {
    conditions.push(eq(model_provider_groups.model_type, options.modelType))
  }

  if (options?.onlyPaidModels) {
    conditions.push(eq(model_provider_groups.requires_unlock, true))
  }

  const result = await db
    .select({
      group_id: model_provider_groups.id,
      model_name: model_provider_groups.model_name,
      model_type: model_provider_groups.model_type,
      description: model_provider_groups.description,
      icon: model_provider_groups.icon,
      is_active: model_provider_groups.is_active,
      requires_unlock: model_provider_groups.requires_unlock,
      unlock_price_usd: model_provider_groups.unlock_price_usd,
      // From LEFT JOIN - will be null if not unlocked
      is_unlocked: sql<boolean>`${title_model_unlocks.id} IS NOT NULL`,
      unlocked_at: title_model_unlocks.unlocked_at,
      purchased_by: title_model_unlocks.purchased_by,
    })
    .from(model_provider_groups)
    .leftJoin(
      title_model_unlocks,
      and(
        eq(title_model_unlocks.model_group_id, model_provider_groups.id),
        eq(title_model_unlocks.title_id, titleId)
      )
    )
    .where(and(...conditions))
    .orderBy(model_provider_groups.model_name)

  return result.map((row) => ({
    group_id: row.group_id,
    model_name: row.model_name,
    model_type: row.model_type || "text",
    description: row.description,
    icon: row.icon,
    is_active: row.is_active ?? true,
    requires_unlock: row.requires_unlock ?? false,
    unlock_price_usd: row.unlock_price_usd ? Number(row.unlock_price_usd) : null,
    is_unlocked: row.is_unlocked,
    unlocked_at: row.unlocked_at,
    purchased_by: row.purchased_by,
  }))
}

/**
 * Check if a specific model is unlocked for a title
 * Optimized single query with JOIN
 */
export async function isModelUnlockedForTitle(
  titleId: string,
  modelGroupId: string
): Promise<boolean> {
  const result = await db
    .select({
      requires_unlock: model_provider_groups.requires_unlock,
      is_unlocked: sql<boolean>`${title_model_unlocks.id} IS NOT NULL`,
    })
    .from(model_provider_groups)
    .leftJoin(
      title_model_unlocks,
      and(
        eq(title_model_unlocks.model_group_id, model_provider_groups.id),
        eq(title_model_unlocks.title_id, titleId)
      )
    )
    .where(eq(model_provider_groups.id, modelGroupId))
    .limit(1)

  if (result.length === 0) {
    return false // Model doesn't exist
  }

  const { requires_unlock, is_unlocked } = result[0]

  // If model doesn't require unlock, it's always accessible
  if (!requires_unlock) {
    return true
  }

  return is_unlocked
}

/**
 * Check if a model is unlocked for a game (via its title)
 * Uses JOIN through games -> titles -> unlocks
 */
export async function isModelUnlockedForGame(
  gameId: string,
  modelGroupId: string
): Promise<boolean> {
  const result = await db
    .select({
      requires_unlock: model_provider_groups.requires_unlock,
      is_unlocked: sql<boolean>`${title_model_unlocks.id} IS NOT NULL`,
    })
    .from(model_provider_groups)
    .leftJoin(
      games,
      sql`1=1` // We just need games for the title_id
    )
    .leftJoin(
      title_model_unlocks,
      and(
        eq(title_model_unlocks.model_group_id, model_provider_groups.id),
        eq(title_model_unlocks.title_id, games.title_id)
      )
    )
    .where(
      and(
        eq(model_provider_groups.id, modelGroupId),
        eq(games.id, gameId),
        isNull(games.deleted_at)
      )
    )
    .limit(1)

  if (result.length === 0) {
    // Fallback: check if model requires unlock at all
    const modelCheck = await db
      .select({ requires_unlock: model_provider_groups.requires_unlock })
      .from(model_provider_groups)
      .where(eq(model_provider_groups.id, modelGroupId))
      .limit(1)

    // If model doesn't exist or doesn't require unlock, allow access
    return modelCheck.length === 0 || !modelCheck[0].requires_unlock
  }

  const { requires_unlock, is_unlocked } = result[0]

  if (!requires_unlock) {
    return true
  }

  return is_unlocked
}

/**
 * Check model unlock by model name (for AI routes)
 * Returns detailed info for error messages
 */
export async function checkModelUnlockByName(
  gameIdOrTitleId: string,
  modelName: string,
  options?: { titleId?: string }
): Promise<{
  allowed: boolean
  requiresUnlock: boolean
  isUnlocked: boolean
  unlockPriceUsd: number | null
  modelGroupId: string | null
}> {
  // If titleId is provided directly, skip the games JOIN (saves ~1 DB round trip)
  const titleId = options?.titleId
  const result = titleId
    ? await db
        .select({
          model_group_id: model_provider_groups.id,
          requires_unlock: model_provider_groups.requires_unlock,
          unlock_price_usd: model_provider_groups.unlock_price_usd,
          title_id: sql<string>`${titleId}`,
          is_unlocked: sql<boolean>`${title_model_unlocks.id} IS NOT NULL`,
        })
        .from(model_provider_groups)
        .leftJoin(
          title_model_unlocks,
          and(
            eq(title_model_unlocks.model_group_id, model_provider_groups.id),
            eq(title_model_unlocks.title_id, titleId)
          )
        )
        .where(
          and(
            eq(model_provider_groups.model_name, modelName),
            eq(model_provider_groups.is_active, true),
            isNull(model_provider_groups.deleted_at)
          )
        )
        .limit(1)
    : await db
        .select({
          model_group_id: model_provider_groups.id,
          requires_unlock: model_provider_groups.requires_unlock,
          unlock_price_usd: model_provider_groups.unlock_price_usd,
          title_id: games.title_id,
          is_unlocked: sql<boolean>`${title_model_unlocks.id} IS NOT NULL`,
        })
        .from(model_provider_groups)
        .innerJoin(games, eq(games.id, gameIdOrTitleId))
        .leftJoin(
          title_model_unlocks,
          and(
            eq(title_model_unlocks.model_group_id, model_provider_groups.id),
            eq(title_model_unlocks.title_id, games.title_id)
          )
        )
        .where(
          and(
            eq(model_provider_groups.model_name, modelName),
            eq(model_provider_groups.is_active, true),
            isNull(model_provider_groups.deleted_at),
            isNull(games.deleted_at)
          )
        )
        .limit(1)

  if (result.length === 0) {
    // Model doesn't exist in groups - might be a direct template, allow access
    return {
      allowed: true,
      requiresUnlock: false,
      isUnlocked: false,
      unlockPriceUsd: null,
      modelGroupId: null,
    }
  }

  const row = result[0]
  const requiresUnlock = row.requires_unlock ?? false
  const isUnlocked = row.is_unlocked

  return {
    allowed: !requiresUnlock || isUnlocked,
    requiresUnlock,
    isUnlocked,
    unlockPriceUsd: row.unlock_price_usd ? Number(row.unlock_price_usd) : null,
    modelGroupId: row.model_group_id,
  }
}

/**
 * Get all unlocks for a title with model details
 */
export async function getTitleUnlocks(titleId: string): Promise<ModelUnlockInfo[]> {
  const result = await db
    .select({
      id: title_model_unlocks.id,
      title_id: title_model_unlocks.title_id,
      model_group_id: title_model_unlocks.model_group_id,
      purchased_by: title_model_unlocks.purchased_by,
      purchase_price_usd: title_model_unlocks.purchase_price_usd,
      wallet_credited_usd: title_model_unlocks.wallet_credited_usd,
      platform_revenue_usd: title_model_unlocks.platform_revenue_usd,
      stripe_session_id: title_model_unlocks.stripe_session_id,
      stripe_payment_intent: title_model_unlocks.stripe_payment_intent,
      unlocked_at: title_model_unlocks.unlocked_at,
      created_at: title_model_unlocks.created_at,
      // Include model info via JOIN
      model_name: model_provider_groups.model_name,
    })
    .from(title_model_unlocks)
    .innerJoin(
      model_provider_groups,
      eq(model_provider_groups.id, title_model_unlocks.model_group_id)
    )
    .where(eq(title_model_unlocks.title_id, titleId))
    .orderBy(title_model_unlocks.unlocked_at)

  return result.map((row) => ({
    id: row.id,
    title_id: row.title_id,
    model_group_id: row.model_group_id,
    purchased_by: row.purchased_by,
    purchase_price_usd: Number(row.purchase_price_usd),
    wallet_credited_usd: Number(row.wallet_credited_usd),
    platform_revenue_usd: Number(row.platform_revenue_usd),
    stripe_session_id: row.stripe_session_id,
    stripe_payment_intent: row.stripe_payment_intent,
    unlocked_at: row.unlocked_at || "",
    created_at: row.created_at || "",
  }))
}

/**
 * Get unlock summary for multiple titles (for dashboard)
 */
export async function getTitleUnlockSummaries(
  ownerIdOrTitleIds: string | string[]
): Promise<TitleUnlockSummary[]> {
  // Build condition based on input type
  const isOwnerQuery = typeof ownerIdOrTitleIds === "string"

  const baseQuery = db
    .select({
      title_id: titles.id,
      title_name: titles.name,
      owner_id: titles.owner_id,
      total_unlocks: sql<number>`COUNT(${title_model_unlocks.id})::int`,
      total_spent_usd: sql<number>`COALESCE(SUM(${title_model_unlocks.purchase_price_usd}), 0)::numeric`,
      unlocks: sql<
        Array<{
          model_group_id: string
          model_name: string
          unlocked_at: string
          purchase_price_usd: number
        }>
      >`
        COALESCE(
          json_agg(
            CASE WHEN ${title_model_unlocks.id} IS NOT NULL THEN
              json_build_object(
                'model_group_id', ${title_model_unlocks.model_group_id},
                'model_name', ${model_provider_groups.model_name},
                'unlocked_at', ${title_model_unlocks.unlocked_at},
                'purchase_price_usd', ${title_model_unlocks.purchase_price_usd}
              )
            ELSE NULL END
          ) FILTER (WHERE ${title_model_unlocks.id} IS NOT NULL),
          '[]'::json
        )
      `,
    })
    .from(titles)
    .leftJoin(title_model_unlocks, eq(title_model_unlocks.title_id, titles.id))
    .leftJoin(
      model_provider_groups,
      eq(model_provider_groups.id, title_model_unlocks.model_group_id)
    )
    .groupBy(titles.id)

  let result
  if (isOwnerQuery) {
    result = await baseQuery
      .where(and(eq(titles.owner_id, ownerIdOrTitleIds), isNull(titles.deleted_at)))
      .orderBy(titles.name)
  } else {
    result = await baseQuery
      .where(and(inArray(titles.id, ownerIdOrTitleIds), isNull(titles.deleted_at)))
      .orderBy(titles.name)
  }

  return result.map((row) => ({
    title_id: row.title_id,
    title_name: row.title_name,
    owner_id: row.owner_id,
    total_unlocks: row.total_unlocks,
    total_spent_usd: Number(row.total_spent_usd),
    unlocks: row.unlocks || [],
  }))
}

// ============================================
// Pending Unlock Operations
// ============================================

/**
 * Create a pending model unlock (before Stripe payment)
 */
export async function createPendingModelUnlock(data: {
  titleId: string
  modelGroupId: string
  userId: string
  ownerId: string
  priceUsd: number
  stripeSessionId: string
}): Promise<PendingModelUnlock> {
  const walletCreditUsd = data.priceUsd * DEVELOPER_CREDIT_RATE
  const platformRevenueUsd = data.priceUsd * PLATFORM_REVENUE_RATE

  const result = await db
    .insert(pending_model_unlocks)
    .values({
      title_id: data.titleId,
      model_group_id: data.modelGroupId,
      user_id: data.userId,
      owner_id: data.ownerId,
      price_usd: data.priceUsd.toFixed(2),
      wallet_credit_usd: walletCreditUsd.toFixed(2),
      platform_revenue_usd: platformRevenueUsd.toFixed(2),
      stripe_session_id: data.stripeSessionId,
      status: "pending",
    })
    .returning()

  const row = result[0]
  return {
    id: row.id,
    title_id: row.title_id,
    model_group_id: row.model_group_id,
    user_id: row.user_id,
    owner_id: row.owner_id,
    price_usd: Number(row.price_usd),
    wallet_credit_usd: Number(row.wallet_credit_usd),
    platform_revenue_usd: Number(row.platform_revenue_usd),
    stripe_session_id: row.stripe_session_id,
    stripe_payment_intent: row.stripe_payment_intent,
    status: row.status as PendingModelUnlock["status"],
    created_at: row.created_at || "",
    completed_at: row.completed_at,
    expires_at: row.expires_at || "",
  }
}

/**
 * Get pending unlock by Stripe session ID
 */
export async function getPendingUnlockBySessionId(
  sessionId: string
): Promise<PendingModelUnlock | null> {
  const result = await db
    .select()
    .from(pending_model_unlocks)
    .where(eq(pending_model_unlocks.stripe_session_id, sessionId))
    .limit(1)

  if (result.length === 0) return null

  const row = result[0]
  return {
    id: row.id,
    title_id: row.title_id,
    model_group_id: row.model_group_id,
    user_id: row.user_id,
    owner_id: row.owner_id,
    price_usd: Number(row.price_usd),
    wallet_credit_usd: Number(row.wallet_credit_usd),
    platform_revenue_usd: Number(row.platform_revenue_usd),
    stripe_session_id: row.stripe_session_id,
    stripe_payment_intent: row.stripe_payment_intent,
    status: row.status as PendingModelUnlock["status"],
    created_at: row.created_at || "",
    completed_at: row.completed_at,
    expires_at: row.expires_at || "",
  }
}

/**
 * Update pending unlock with payment intent
 */
export async function updatePendingUnlockPaymentIntent(
  sessionId: string,
  paymentIntentId: string
): Promise<void> {
  await db
    .update(pending_model_unlocks)
    .set({ stripe_payment_intent: paymentIntentId })
    .where(eq(pending_model_unlocks.stripe_session_id, sessionId))
}

// ============================================
// Unlock Completion (Webhook Handler)
// ============================================

/**
 * Complete a model unlock after successful payment
 * - Creates the unlock record
 * - Credits 80% to developer's wallet
 * - Updates pending record status
 */
export async function completeModelUnlock(
  sessionId: string,
  paymentIntentId?: string
): Promise<{
  success: boolean
  unlock?: ModelUnlockInfo
  error?: string
}> {
  try {
    // Get pending unlock
    const pending = await getPendingUnlockBySessionId(sessionId)
    if (!pending) {
      return { success: false, error: "Pending unlock not found" }
    }

    if (pending.status === "completed") {
      return { success: false, error: "Unlock already completed" }
    }

    // Check if already unlocked (idempotency)
    const existingUnlock = await db
      .select({ id: title_model_unlocks.id })
      .from(title_model_unlocks)
      .where(
        and(
          eq(title_model_unlocks.title_id, pending.title_id),
          eq(title_model_unlocks.model_group_id, pending.model_group_id)
        )
      )
      .limit(1)

    if (existingUnlock.length > 0) {
      // Already unlocked, just mark pending as completed
      await db
        .update(pending_model_unlocks)
        .set({
          status: "completed",
          completed_at: sql`CURRENT_TIMESTAMP`,
          stripe_payment_intent: paymentIntentId || pending.stripe_payment_intent,
        })
        .where(eq(pending_model_unlocks.stripe_session_id, sessionId))

      return { success: true }
    }

    // Create unlock and credit wallet in a transaction
    const result = await db.transaction(async (tx) => {
      // 1. Create unlock record
      const [unlock] = await tx
        .insert(title_model_unlocks)
        .values({
          title_id: pending.title_id,
          model_group_id: pending.model_group_id,
          purchased_by: pending.user_id,
          purchase_price_usd: pending.price_usd.toFixed(2),
          wallet_credited_usd: pending.wallet_credit_usd.toFixed(2),
          platform_revenue_usd: pending.platform_revenue_usd.toFixed(2),
          stripe_session_id: sessionId,
          stripe_payment_intent: paymentIntentId || pending.stripe_payment_intent,
        })
        .returning()

      // 2. Update pending status
      await tx
        .update(pending_model_unlocks)
        .set({
          status: "completed",
          completed_at: sql`CURRENT_TIMESTAMP`,
          stripe_payment_intent: paymentIntentId || pending.stripe_payment_intent,
        })
        .where(eq(pending_model_unlocks.stripe_session_id, sessionId))

      return unlock
    })

    // 3. Credit developer's wallet (outside transaction for better isolation)
    await rechargeWallet(pending.owner_id, pending.wallet_credit_usd, {
      paymentMethod: "model_unlock",
      paymentId: sessionId,
      paymentIntent: paymentIntentId || pending.stripe_payment_intent || undefined,
      description: `Model unlock credit (80% of $${pending.price_usd.toFixed(2)})`,
      metadata: {
        type: "model_unlock_credit",
        title_id: pending.title_id,
        model_group_id: pending.model_group_id,
        original_price_usd: pending.price_usd,
        credit_rate: DEVELOPER_CREDIT_RATE,
      },
    })

    console.log(
      `[MODEL-UNLOCK] Completed unlock: title=${pending.title_id}, model=${pending.model_group_id}, ` +
        `price=$${pending.price_usd}, wallet_credit=$${pending.wallet_credit_usd}`
    )

    return {
      success: true,
      unlock: {
        id: result.id,
        title_id: result.title_id,
        model_group_id: result.model_group_id,
        purchased_by: result.purchased_by,
        purchase_price_usd: Number(result.purchase_price_usd),
        wallet_credited_usd: Number(result.wallet_credited_usd),
        platform_revenue_usd: Number(result.platform_revenue_usd),
        stripe_session_id: result.stripe_session_id,
        stripe_payment_intent: result.stripe_payment_intent,
        unlocked_at: result.unlocked_at || "",
        created_at: result.created_at || "",
      },
    }
  } catch (error) {
    console.error("[MODEL-UNLOCK] Failed to complete unlock:", error)
    return { success: false, error: String(error) }
  }
}

/**
 * Mark pending unlock as failed
 */
export async function failPendingUnlock(sessionId: string): Promise<void> {
  await db
    .update(pending_model_unlocks)
    .set({ status: "failed" })
    .where(eq(pending_model_unlocks.stripe_session_id, sessionId))
}

// ============================================
// Admin Functions
// ============================================

/**
 * Get model group with unlock pricing info
 */
export async function getModelGroupUnlockInfo(modelGroupId: string): Promise<{
  id: string
  model_name: string
  requires_unlock: boolean
  unlock_price_usd: number | null
  total_unlocks: number
  total_revenue_usd: number
} | null> {
  const result = await db
    .select({
      id: model_provider_groups.id,
      model_name: model_provider_groups.model_name,
      requires_unlock: model_provider_groups.requires_unlock,
      unlock_price_usd: model_provider_groups.unlock_price_usd,
      total_unlocks: sql<number>`COUNT(${title_model_unlocks.id})::int`,
      total_revenue_usd: sql<number>`COALESCE(SUM(${title_model_unlocks.platform_revenue_usd}), 0)::numeric`,
    })
    .from(model_provider_groups)
    .leftJoin(
      title_model_unlocks,
      eq(title_model_unlocks.model_group_id, model_provider_groups.id)
    )
    .where(eq(model_provider_groups.id, modelGroupId))
    .groupBy(model_provider_groups.id)
    .limit(1)

  if (result.length === 0) return null

  const row = result[0]
  return {
    id: row.id,
    model_name: row.model_name,
    requires_unlock: row.requires_unlock ?? false,
    unlock_price_usd: row.unlock_price_usd ? Number(row.unlock_price_usd) : null,
    total_unlocks: row.total_unlocks,
    total_revenue_usd: Number(row.total_revenue_usd),
  }
}

/**
 * Update model unlock settings
 */
export async function updateModelUnlockSettings(
  modelGroupId: string,
  settings: {
    requiresUnlock?: boolean
    unlockPriceUsd?: number | null
  }
): Promise<void> {
  const updateData: Record<string, unknown> = {
    updated_at: sql`NOW()`,
  }

  if (settings.requiresUnlock !== undefined) {
    updateData.requires_unlock = settings.requiresUnlock
  }

  if (settings.unlockPriceUsd !== undefined) {
    updateData.unlock_price_usd = settings.unlockPriceUsd?.toFixed(2) ?? null
  }

  await db
    .update(model_provider_groups)
    .set(updateData)
    .where(eq(model_provider_groups.id, modelGroupId))

  console.log(
    `[MODEL-UNLOCK] Updated unlock settings for model ${modelGroupId}:`,
    settings
  )
}

/**
 * Get all paid models with unlock stats (for admin dashboard)
 */
export async function getPaidModelsWithStats(): Promise<
  Array<{
    group_id: string
    model_name: string
    model_type: string
    unlock_price_usd: number
    total_unlocks: number
    total_revenue_usd: number
    is_active: boolean
  }>
> {
  const result = await db
    .select({
      group_id: model_provider_groups.id,
      model_name: model_provider_groups.model_name,
      model_type: model_provider_groups.model_type,
      unlock_price_usd: model_provider_groups.unlock_price_usd,
      is_active: model_provider_groups.is_active,
      total_unlocks: sql<number>`COUNT(${title_model_unlocks.id})::int`,
      total_revenue_usd: sql<number>`COALESCE(SUM(${title_model_unlocks.platform_revenue_usd}), 0)::numeric`,
    })
    .from(model_provider_groups)
    .leftJoin(
      title_model_unlocks,
      eq(title_model_unlocks.model_group_id, model_provider_groups.id)
    )
    .where(
      and(
        eq(model_provider_groups.requires_unlock, true),
        isNull(model_provider_groups.deleted_at)
      )
    )
    .groupBy(model_provider_groups.id)
    .orderBy(model_provider_groups.model_name)

  return result.map((row) => ({
    group_id: row.group_id,
    model_name: row.model_name,
    model_type: row.model_type || "text",
    unlock_price_usd: Number(row.unlock_price_usd),
    total_unlocks: row.total_unlocks,
    total_revenue_usd: Number(row.total_revenue_usd),
    is_active: row.is_active ?? true,
  }))
}

