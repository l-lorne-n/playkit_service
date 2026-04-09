/**
 * Title Model Unlocks API
 * GET /api/titles/[titleId]/model-unlocks - Get all model unlock info for a title
 *
 * Returns:
 * - All available models with their unlock status
 * - Which models are already unlocked
 * - Pricing information for locked models
 */

import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import * as Sentry from "@sentry/nextjs"
import { db } from "@playkit/db"
import { titles } from "@playkit/db/schema"
import { eq, and, isNull } from "@playkit/db/orm"
import {
  getModelsWithUnlockStatus,
  getTitleUnlocks,
  DEVELOPER_CREDIT_RATE,
} from "@playkit/db"

interface RouteParams {
  params: Promise<{ titleId: string }>
}

/**
 * GET /api/titles/[titleId]/model-unlocks
 * Get all models with their unlock status for a title
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { userId, orgId } = await auth()
    const { titleId } = await params

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const ownerId = orgId || userId
    const { searchParams } = new URL(request.url)
    const modelType = searchParams.get("modelType") as
      | "text"
      | "image"
      | "transcription"
      | "3d"
      | null
    const onlyPaid = searchParams.get("onlyPaid") === "true"

    // 1. Verify title exists and user owns it
    const title = await db
      .select({
        id: titles.id,
        name: titles.name,
        owner_id: titles.owner_id,
      })
      .from(titles)
      .where(
        and(
          eq(titles.id, titleId),
          eq(titles.owner_id, ownerId),
          isNull(titles.deleted_at)
        )
      )
      .limit(1)

    if (title.length === 0) {
      return NextResponse.json(
        { error: "Title not found or access denied" },
        { status: 404 }
      )
    }

    // 2. Get all models with unlock status
    const models = await getModelsWithUnlockStatus(titleId, {
      modelType: modelType || undefined,
      onlyPaidModels: onlyPaid,
    })

    // 3. Categorize models
    const freeModels = models.filter((m) => !m.requires_unlock)
    const paidModels = models.filter((m) => m.requires_unlock)
    const unlockedModels = paidModels.filter((m) => m.is_unlocked)
    const lockedModels = paidModels.filter((m) => !m.is_unlocked)

    // 4. Calculate totals
    const totalUnlockCost = lockedModels.reduce(
      (sum, m) => sum + (m.unlock_price_usd || 0),
      0
    )
    const totalWalletCredit = totalUnlockCost * DEVELOPER_CREDIT_RATE

    return NextResponse.json({
      success: true,
      title: {
        id: title[0].id,
        name: title[0].name,
      },
      models: models.map((m) => ({
        groupId: m.group_id,
        modelName: m.model_name,
        modelType: m.model_type,
        description: m.description,
        icon: m.icon,
        isActive: m.is_active,
        requiresUnlock: m.requires_unlock,
        unlockPriceUsd: m.unlock_price_usd,
        isUnlocked: m.is_unlocked,
        unlockedAt: m.unlocked_at,
        purchasedBy: m.purchased_by,
        // Include wallet credit info for unlockable models
        walletCreditUsd: m.unlock_price_usd
          ? m.unlock_price_usd * DEVELOPER_CREDIT_RATE
          : null,
      })),
      summary: {
        totalModels: models.length,
        freeModels: freeModels.length,
        paidModels: paidModels.length,
        unlockedModels: unlockedModels.length,
        lockedModels: lockedModels.length,
        totalUnlockCost,
        totalWalletCredit,
        creditRate: DEVELOPER_CREDIT_RATE,
      },
    })
  } catch (error) {
    console.error("[TITLE-MODEL-UNLOCKS] Error fetching unlock status:", error)
    Sentry.captureException(error, {
      tags: { api: "titles/model-unlocks", method: "GET" },
    })

    return NextResponse.json(
      { error: "Failed to fetch model unlock status" },
      { status: 500 }
    )
  }
}

/**
 * GET /api/titles/[titleId]/model-unlocks/history
 * Get unlock purchase history for a title
 */
export async function getUnlockHistory(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { userId, orgId } = await auth()
    const { titleId } = await params

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const ownerId = orgId || userId

    // Verify ownership
    const title = await db
      .select({ id: titles.id, owner_id: titles.owner_id })
      .from(titles)
      .where(
        and(
          eq(titles.id, titleId),
          eq(titles.owner_id, ownerId),
          isNull(titles.deleted_at)
        )
      )
      .limit(1)

    if (title.length === 0) {
      return NextResponse.json(
        { error: "Title not found or access denied" },
        { status: 404 }
      )
    }

    const unlocks = await getTitleUnlocks(titleId)

    const totalSpent = unlocks.reduce((sum, u) => sum + u.purchase_price_usd, 0)
    const totalCredited = unlocks.reduce(
      (sum, u) => sum + u.wallet_credited_usd,
      0
    )

    return NextResponse.json({
      success: true,
      unlocks: unlocks.map((u) => ({
        id: u.id,
        modelGroupId: u.model_group_id,
        purchasedBy: u.purchased_by,
        purchasePriceUsd: u.purchase_price_usd,
        walletCreditedUsd: u.wallet_credited_usd,
        platformRevenueUsd: u.platform_revenue_usd,
        unlockedAt: u.unlocked_at,
      })),
      summary: {
        totalUnlocks: unlocks.length,
        totalSpentUsd: totalSpent,
        totalWalletCreditedUsd: totalCredited,
      },
    })
  } catch (error) {
    console.error("[TITLE-MODEL-UNLOCKS] Error fetching history:", error)
    Sentry.captureException(error)

    return NextResponse.json(
      { error: "Failed to fetch unlock history" },
      { status: 500 }
    )
  }
}

