import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getOwnerContext } from "@/utils/owner"
import { requireGameOwnership } from "@/utils/game-permissions"
import {
  getIapProduct,
  updateIapProduct,
  deleteIapProduct,
  validateSku,
} from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

/**
 * GET /api/games/[gameId]/iap-products/[productId]
 * Get a specific IAP product
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ gameId: string; productId: string }> }
) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED },
        { status: 401 }
      )
    }

    const { ownerId } = await getOwnerContext()
    const { gameId, productId } = await context.params

    // Verify ownership
    const { result } = await requireGameOwnership(gameId, ownerId)
    if (!result.allowed) {
      return NextResponse.json(
        { error: result.errorMessage, code: result.errorCode },
        { status: result.statusCode || 404 }
      )
    }

    const product = await getIapProduct(productId)

    if (!product) {
      return NextResponse.json(
        { error: "IAP product not found" },
        { status: 404 }
      )
    }

    // Verify product belongs to this game
    if (product.game_id !== gameId) {
      return NextResponse.json(
        { error: "IAP product not found" },
        { status: 404 }
      )
    }

    return NextResponse.json({ product })
  } catch (error) {
    console.error("Error fetching IAP product:", error)
    await captureApiError(error, "/api/games/[gameId]/iap-products/[productId]", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

/**
 * PATCH /api/games/[gameId]/iap-products/[productId]
 * Update an IAP product
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ gameId: string; productId: string }> }
) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED },
        { status: 401 }
      )
    }

    const { ownerId } = await getOwnerContext()
    const { gameId, productId } = await context.params
    const body = await request.json()

    // Verify ownership
    const { result, game } = await requireGameOwnership(gameId, ownerId)
    if (!result.allowed) {
      return NextResponse.json(
        { error: result.errorMessage, code: result.errorCode },
        { status: result.statusCode || 404 }
      )
    }

    // Check if game is modifiable
    if (game?.is_suspended) {
      return NextResponse.json(
        { error: "Game is suspended. Cannot update products.", code: ERROR_CODES.GAME_SUSPENDED },
        { status: 403 }
      )
    }

    if (game?.is_hosted) {
      return NextResponse.json(
        { error: "Game is hosted by the platform. Cannot update products.", code: ERROR_CODES.GAME_HOSTED },
        { status: 403 }
      )
    }

    // Verify product exists and belongs to this game
    const existingProduct = await getIapProduct(productId)
    if (!existingProduct || existingProduct.game_id !== gameId) {
      return NextResponse.json(
        { error: "IAP product not found" },
        { status: 404 }
      )
    }

    // Validate SKU if provided
    if (body.sku !== undefined && !validateSku(body.sku)) {
      return NextResponse.json(
        { error: "SKU must contain only lowercase letters, numbers, underscores, and dots" },
        { status: 400 }
      )
    }

    // Validate price if provided
    if (body.price_usd !== undefined && (typeof body.price_usd !== 'number' || body.price_usd <= 0)) {
      return NextResponse.json(
        { error: "Price must be a positive number" },
        { status: 400 }
      )
    }

    // Validate recharge_rate if provided (per-product conversion rate)
    if (body.recharge_rate !== undefined && (typeof body.recharge_rate !== 'number' || body.recharge_rate < 0 || body.recharge_rate > 1)) {
      return NextResponse.json(
        { error: "recharge_rate must be a number between 0 and 1" },
        { status: 400 }
      )
    }

    // Update product
    const product = await updateIapProduct(productId, {
      sku: body.sku,
      name: body.name,
      description: body.description,
      price_usd: body.price_usd,
      recharge_rate: body.recharge_rate,
      credits_amount: body.credits_amount,
      display_amount: body.display_amount,
      platform_product_id: body.platform_product_id,
      is_active: body.is_active,
      sort_order: body.sort_order
    })

    return NextResponse.json({ product })
  } catch (error: any) {
    console.error("Error updating IAP product:", error)
    await captureApiError(error, "/api/games/[gameId]/iap-products/[productId]", "PATCH")

    // Return validation/conflict errors with appropriate status
    if (error.message?.includes('already exists')) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 }
      )
    }

    if (error.message?.includes('must') || error.message?.includes('not found')) {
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
 * DELETE /api/games/[gameId]/iap-products/[productId]
 * Delete an IAP product
 */
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ gameId: string; productId: string }> }
) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED },
        { status: 401 }
      )
    }

    const { ownerId } = await getOwnerContext()
    const { gameId, productId } = await context.params

    // Verify ownership
    const { result, game } = await requireGameOwnership(gameId, ownerId)
    if (!result.allowed) {
      return NextResponse.json(
        { error: result.errorMessage, code: result.errorCode },
        { status: result.statusCode || 404 }
      )
    }

    // Check if game is modifiable
    if (game?.is_suspended) {
      return NextResponse.json(
        { error: "Game is suspended. Cannot delete products.", code: ERROR_CODES.GAME_SUSPENDED },
        { status: 403 }
      )
    }

    if (game?.is_hosted) {
      return NextResponse.json(
        { error: "Game is hosted by the platform. Cannot delete products.", code: ERROR_CODES.GAME_HOSTED },
        { status: 403 }
      )
    }

    // Verify product exists and belongs to this game
    const existingProduct = await getIapProduct(productId)
    if (!existingProduct || existingProduct.game_id !== gameId) {
      return NextResponse.json(
        { error: "IAP product not found" },
        { status: 404 }
      )
    }

    const deleted = await deleteIapProduct(productId)

    if (!deleted) {
      return NextResponse.json(
        { error: "Failed to delete IAP product" },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting IAP product:", error)
    await captureApiError(error, "/api/games/[gameId]/iap-products/[productId]", "DELETE")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
