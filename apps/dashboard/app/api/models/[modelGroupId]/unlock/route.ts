/**
 * Model Unlock API
 * POST /api/models/[modelGroupId]/unlock - Purchase model unlock for a title
 *
 * Creates a Stripe checkout session for model unlock.
 * After payment:
 * - Model is unlocked for the specified title (all channels)
 * - 80% of payment goes to developer's unified wallet
 * - 20% is platform revenue
 */

import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import * as Sentry from "@sentry/nextjs"
import Stripe from "stripe"
import { getStripeInstance } from "@/lib/stripe"
import { db } from "@playkit/db"
import { model_provider_groups, titles, title_model_unlocks } from "@playkit/db/schema"
import { eq, and, isNull } from "@playkit/db/orm"
import {
  createPendingModelUnlock,
  DEVELOPER_CREDIT_RATE,
  PLATFORM_REVENUE_RATE,
} from "@playkit/db"
import { isChineseRegion } from "@/lib/geo-utils"

interface RouteParams {
  params: Promise<{ modelGroupId: string }>
}

/**
 * POST /api/models/[modelGroupId]/unlock
 * Create a checkout session to unlock a model for a title
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { userId, orgId } = await auth()
    const { modelGroupId } = await params

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { titleId } = body

    if (!titleId) {
      return NextResponse.json(
        { error: "titleId is required" },
        { status: 400 }
      )
    }

    // Determine owner_id (org or user)
    const ownerId = orgId || userId

    // 1. Verify model group exists and requires unlock
    const modelGroup = await db
      .select({
        id: model_provider_groups.id,
        model_name: model_provider_groups.model_name,
        requires_unlock: model_provider_groups.requires_unlock,
        unlock_price_usd: model_provider_groups.unlock_price_usd,
      })
      .from(model_provider_groups)
      .where(
        and(
          eq(model_provider_groups.id, modelGroupId),
          eq(model_provider_groups.is_active, true),
          isNull(model_provider_groups.deleted_at)
        )
      )
      .limit(1)

    if (modelGroup.length === 0) {
      return NextResponse.json({ error: "Model not found" }, { status: 404 })
    }

    const model = modelGroup[0]

    if (!model.requires_unlock) {
      return NextResponse.json(
        { error: "This model does not require unlock" },
        { status: 400 }
      )
    }

    if (!model.unlock_price_usd || Number(model.unlock_price_usd) <= 0) {
      return NextResponse.json(
        { error: "Model unlock price not configured" },
        { status: 400 }
      )
    }

    const priceUsd = Number(model.unlock_price_usd)

    // 2. Verify title exists and user owns it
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

    // 3. Check if already unlocked
    const existingUnlock = await db
      .select({ id: title_model_unlocks.id })
      .from(title_model_unlocks)
      .where(
        and(
          eq(title_model_unlocks.title_id, titleId),
          eq(title_model_unlocks.model_group_id, modelGroupId)
        )
      )
      .limit(1)

    if (existingUnlock.length > 0) {
      return NextResponse.json(
        { error: "Model already unlocked for this title" },
        { status: 400 }
      )
    }

    // 4. Create Stripe checkout session
    const stripe = getStripeInstance()
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://localhost:3000"
    const isChinaUser = isChineseRegion(request)

    const priceInCents = Math.round(priceUsd * 100)
    const walletCreditUsd = priceUsd * DEVELOPER_CREDIT_RATE
    const platformRevenueUsd = priceUsd * PLATFORM_REVENUE_RATE

    const paymentMethodTypes: Stripe.Checkout.SessionCreateParams.PaymentMethodType[] =
      isChinaUser ? ["card", "alipay", "wechat_pay"] : ["card"]

    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      payment_method_types: paymentMethodTypes,
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `Unlock Model: ${model.model_name}`,
              description: `Unlock ${model.model_name} for "${title[0].name}". You will also receive $${walletCreditUsd.toFixed(2)} wallet credit (${Math.round(DEVELOPER_CREDIT_RATE * 100)}% of payment).`,
            },
            unit_amount: priceInCents,
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${baseUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&type=model_unlock`,
      cancel_url: `${baseUrl}/payment/cancel?type=model_unlock`,
      metadata: {
        type: "model_unlock",
        user_id: userId,
        owner_id: ownerId,
        title_id: titleId,
        model_group_id: modelGroupId,
        price_usd: priceUsd.toString(),
        wallet_credit_usd: walletCreditUsd.toString(),
        platform_revenue_usd: platformRevenueUsd.toString(),
      },
    }

    if (isChinaUser) {
      sessionParams.payment_method_options = {
        wechat_pay: { client: "web" },
      }
    }

    const session = await stripe.checkout.sessions.create(sessionParams)

    // 5. Create pending unlock record
    await createPendingModelUnlock({
      titleId,
      modelGroupId,
      userId,
      ownerId,
      priceUsd,
      stripeSessionId: session.id,
    })

    console.log(
      `[MODEL-UNLOCK] Created checkout session ${session.id} for model ${model.model_name}, ` +
        `title ${titleId}, price $${priceUsd}, wallet credit $${walletCreditUsd}`
    )

    return NextResponse.json({
      success: true,
      sessionId: session.id,
      checkoutUrl: session.url,
      model: {
        id: model.id,
        name: model.model_name,
      },
      title: {
        id: title[0].id,
        name: title[0].name,
      },
      pricing: {
        priceUsd,
        walletCreditUsd,
        platformRevenueUsd,
        creditRate: DEVELOPER_CREDIT_RATE,
      },
    })
  } catch (error) {
    console.error("[MODEL-UNLOCK] Error creating unlock session:", error)
    Sentry.captureException(error, {
      tags: { api: "models/unlock", method: "POST" },
    })

    return NextResponse.json(
      { error: "Failed to create unlock session" },
      { status: 500 }
    )
  }
}

/**
 * GET /api/models/[modelGroupId]/unlock
 * Get unlock info for a specific model
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { userId, orgId } = await auth()
    const { modelGroupId } = await params

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const ownerId = orgId || userId
    const { searchParams } = new URL(request.url)
    const titleId = searchParams.get("titleId")

    // Get model info
    const modelGroup = await db
      .select({
        id: model_provider_groups.id,
        model_name: model_provider_groups.model_name,
        model_type: model_provider_groups.model_type,
        description: model_provider_groups.description,
        icon: model_provider_groups.icon,
        requires_unlock: model_provider_groups.requires_unlock,
        unlock_price_usd: model_provider_groups.unlock_price_usd,
      })
      .from(model_provider_groups)
      .where(
        and(
          eq(model_provider_groups.id, modelGroupId),
          eq(model_provider_groups.is_active, true),
          isNull(model_provider_groups.deleted_at)
        )
      )
      .limit(1)

    if (modelGroup.length === 0) {
      return NextResponse.json({ error: "Model not found" }, { status: 404 })
    }

    const model = modelGroup[0]
    const priceUsd = model.unlock_price_usd ? Number(model.unlock_price_usd) : null

    // If titleId provided, check unlock status
    let isUnlocked = false
    let unlockInfo = null

    if (titleId) {
      const unlock = await db
        .select({
          id: title_model_unlocks.id,
          purchased_by: title_model_unlocks.purchased_by,
          purchase_price_usd: title_model_unlocks.purchase_price_usd,
          unlocked_at: title_model_unlocks.unlocked_at,
        })
        .from(title_model_unlocks)
        .where(
          and(
            eq(title_model_unlocks.title_id, titleId),
            eq(title_model_unlocks.model_group_id, modelGroupId)
          )
        )
        .limit(1)

      if (unlock.length > 0) {
        isUnlocked = true
        unlockInfo = {
          purchasedBy: unlock[0].purchased_by,
          purchasePriceUsd: Number(unlock[0].purchase_price_usd),
          unlockedAt: unlock[0].unlocked_at,
        }
      }
    }

    return NextResponse.json({
      success: true,
      model: {
        id: model.id,
        name: model.model_name,
        type: model.model_type,
        description: model.description,
        icon: model.icon,
        requiresUnlock: model.requires_unlock ?? false,
        unlockPriceUsd: priceUsd,
      },
      unlock: {
        isUnlocked,
        info: unlockInfo,
      },
      pricing: priceUsd
        ? {
            priceUsd,
            walletCreditUsd: priceUsd * DEVELOPER_CREDIT_RATE,
            creditRate: DEVELOPER_CREDIT_RATE,
          }
        : null,
    })
  } catch (error) {
    console.error("[MODEL-UNLOCK] Error fetching unlock info:", error)
    Sentry.captureException(error, {
      tags: { api: "models/unlock", method: "GET" },
    })

    return NextResponse.json(
      { error: "Failed to fetch unlock info" },
      { status: 500 }
    )
  }
}

