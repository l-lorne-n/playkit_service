import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { gateGameAccess } from "@/app/api/_lib/game-gate"
import {
  getIapProducts,
  createIapProduct,
  updateIapProductsOrder,
  validateSku,
} from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

/**
 * GET /api/games/[gameId]/iap-products
 * Get all IAP products for a game
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ gameId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    const { ownerId, orgRole } = await getOwnerContext()
    const { gameId } = await context.params

    const g = await gateGameAccess({
      gameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "game:read",
    })
    if (!g.ok) return g.response

    // Get query params
    const searchParams = request.nextUrl.searchParams
    const activeOnly = searchParams.get('activeOnly') === 'true'
    const limit = Math.min(parseInt(searchParams.get('limit') || '100'), 100)
    const offset = parseInt(searchParams.get('offset') || '0')

    const products = await getIapProducts(gameId, { activeOnly, limit, offset })

    return NextResponse.json({ products })
  } catch (error) {
    console.error("Error fetching IAP products:", error)
    await captureApiError(error, "/api/games/[gameId]/iap-products", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

/**
 * POST /api/games/[gameId]/iap-products
 * Create a new IAP product
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ gameId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    const { ownerId, orgRole } = await getOwnerContext()
    const { gameId } = await context.params
    const body = await request.json()

    const g = await gateGameAccess({
      gameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "game:edit",
      requireModifiable: true,
    })
    if (!g.ok) return g.response

    // Validate required fields
    const { sku, name, price_usd, recharge_rate, description, credits_amount, display_amount, platform_product_id, is_active, sort_order } = body

    if (!sku || typeof sku !== 'string') {
      return NextResponse.json(
        { error: "SKU is required" },
        { status: 400 }
      )
    }

    if (!validateSku(sku)) {
      return NextResponse.json(
        { error: "SKU must contain only lowercase letters, numbers, underscores, and dots" },
        { status: 400 }
      )
    }

    if (!name || typeof name !== 'string') {
      return NextResponse.json(
        { error: "Name is required" },
        { status: 400 }
      )
    }

    if (typeof price_usd !== 'number' || price_usd <= 0) {
      return NextResponse.json(
        { error: "Price must be a positive number" },
        { status: 400 }
      )
    }

    // Validate recharge_rate if provided (per-product conversion rate for tiered pricing)
    if (recharge_rate !== undefined) {
      if (typeof recharge_rate !== 'number' || recharge_rate < 0 || recharge_rate > 1) {
        return NextResponse.json(
          { error: "recharge_rate must be a number between 0 and 1" },
          { status: 400 }
        )
      }
    }

    // Create product
    const product = await createIapProduct(gameId, {
      sku,
      name,
      price_usd,
      recharge_rate,
      description,
      credits_amount,
      display_amount,
      platform_product_id,
      is_active,
      sort_order
    })

    return NextResponse.json({ product }, { status: 201 })
  } catch (error: any) {
    console.error("Error creating IAP product:", error)
    await captureApiError(error, "/api/games/[gameId]/iap-products", "POST")

    // Return validation/conflict errors with appropriate status
    if (error.message?.includes('already exists')) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 }
      )
    }

    if (error.message?.includes('must') || error.message?.includes('required')) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

/**
 * PATCH /api/games/[gameId]/iap-products
 * Batch update product sort order (for drag-and-drop reordering)
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ gameId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    const { ownerId, orgRole } = await getOwnerContext()
    const { gameId } = await context.params
    const body = await request.json()

    const g = await gateGameAccess({
      gameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "game:edit",
      requireModifiable: true,
    })
    if (!g.ok) return g.response

    // Validate body: { order: Record<string, number> } where key is productId and value is sort_order
    const { order } = body
    if (!order || typeof order !== 'object') {
      return NextResponse.json(
        { error: "Order map is required. Format: { order: { productId: sortOrder, ... } }" },
        { status: 400 }
      )
    }

    // Validate that all values are numbers
    for (const [productId, sortOrder] of Object.entries(order)) {
      if (typeof sortOrder !== 'number' || sortOrder < 0) {
        return NextResponse.json(
          { error: `Invalid sort order for product ${productId}. Must be a non-negative number.` },
          { status: 400 }
        )
      }
    }

    await updateIapProductsOrder(gameId, order)

    // Return updated products
    const products = await getIapProducts(gameId)

    return NextResponse.json({ products })
  } catch (error: any) {
    console.error("Error reordering IAP products:", error)
    await captureApiError(error, "/api/games/[gameId]/iap-products", "PATCH")

    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
