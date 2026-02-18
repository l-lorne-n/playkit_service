import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import {
  getProviderGroupsWithStats,
  createProviderGroup,
  isModelNameAvailable,
  getAvailableTemplatesForGroup,
} from "@playkit/db"

/**
 * GET /api/admin/model-groups
 * Fetch all provider groups with statistics
 *
 * Query params:
 * - modelType: 'text' | 'image' | 'transcription' | '3d'
 * - isActive: 'true' | 'false'
 * - availableTemplates: 'true' - returns available templates instead of groups
 */
export async function GET(request: NextRequest) {
  try {
    await requireRole(["maintainer", "administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const modelType = searchParams.get("modelType") as "text" | "image" | "transcription" | "3d" | null
    const isActiveParam = searchParams.get("isActive")
    const availableTemplates = searchParams.get("availableTemplates") === "true"

    // If requesting available templates for assignment
    if (availableTemplates) {
      const templates = await getAvailableTemplatesForGroup(modelType || undefined)
      return NextResponse.json(templates)
    }

    // Otherwise return groups with stats
    const groups = await getProviderGroupsWithStats({
      modelType: modelType || undefined,
      isActive: isActiveParam === "true" ? true : isActiveParam === "false" ? false : undefined,
    })

    return NextResponse.json(groups)
  } catch (error) {
    console.error("[ADMIN] Failed to fetch model groups:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

/**
 * POST /api/admin/model-groups
 * Create a new provider group
 *
 * Body:
 * - modelName: string (required)
 * - modelType: 'text' | 'image' | 'transcription' | '3d'
 * - description: string
 * - enableFailover: boolean
 * - maxFailoverAttempts: number (1-10)
 * - failoverDelayMs: number (0-5000)
 * - icon: string (optional)
 */
export async function POST(request: NextRequest) {
  try {
    await requireRole(["maintainer", "administrator", "super_admin", "creator"])

    const body = await request.json()
    const {
      modelName,
      modelType = "text",
      description,
      enableFailover = true,
      maxFailoverAttempts = 3,
      failoverDelayMs = 500,
      icon,
      // Image input capability
      supportsImageInput = false,
      maxInputImages,
      // Audio input capability
      supportsAudioInput = false,
      maxInputAudios,
      // Image output size validation (for image models)
      sizeValidationMode,
      sizeValidationMaxWidth,
      sizeValidationMaxHeight,
      sizeValidationMultiplier,
      sizeValidationEnum,
      sizeAspectRatioMap,
      // Model unlock/pricing
      requiresUnlock = false,
      unlockPriceUsd,
    } = body

    // Validate required fields
    if (!modelName || typeof modelName !== "string" || modelName.trim().length === 0) {
      return NextResponse.json(
        { error: "Model name is required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    // Validate modelType
    const validTypes = ["text", "image", "transcription", "3d"]
    if (!validTypes.includes(modelType)) {
      return NextResponse.json(
        { error: "Invalid model type", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    // Validate numeric fields
    if (typeof maxFailoverAttempts !== "number" || maxFailoverAttempts < 1 || maxFailoverAttempts > 10) {
      return NextResponse.json(
        { error: "maxFailoverAttempts must be between 1 and 10", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    if (typeof failoverDelayMs !== "number" || failoverDelayMs < 0 || failoverDelayMs > 5000) {
      return NextResponse.json(
        { error: "failoverDelayMs must be between 0 and 5000", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    // Check if model name is available
    const isAvailable = await isModelNameAvailable(modelName.trim())
    if (!isAvailable) {
      return NextResponse.json(
        { error: "Model name already exists", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    // Handle description - can be string or i18n object
    let processedDescription: string | undefined
    if (description !== undefined && description !== null) {
      if (typeof description === "string") {
        processedDescription = description.trim() || undefined
      } else if (typeof description === "object") {
        // i18n object - store as JSON string
        processedDescription = JSON.stringify(description)
      }
    }

    // Create the group
    const group = await createProviderGroup({
      modelName: modelName.trim(),
      modelType,
      description: processedDescription,
      enableFailover,
      maxFailoverAttempts,
      failoverDelayMs,
      icon: icon || undefined,
      // Image input capability
      supportsImageInput,
      maxInputImages,
      // Audio input capability
      supportsAudioInput,
      maxInputAudios,
      // Image output size validation (for image models)
      sizeValidationMode,
      sizeValidationMaxWidth,
      sizeValidationMaxHeight,
      sizeValidationMultiplier,
      sizeValidationEnum,
      sizeAspectRatioMap,
      // Model unlock/pricing
      requiresUnlock,
      unlockPriceUsd: requiresUnlock ? unlockPriceUsd : undefined,
    })

    return NextResponse.json(group, { status: 201 })
  } catch (error) {
    console.error("[ADMIN] Failed to create model group:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
