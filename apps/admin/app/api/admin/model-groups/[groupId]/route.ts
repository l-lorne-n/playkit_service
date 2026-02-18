import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import {
  getProviderGroupById,
  updateProviderGroup,
  deleteProviderGroup,
  getGroupTemplatesForAdmin,
  isModelNameAvailable,
} from "@playkit/db"

type RouteContext = {
  params: Promise<{ groupId: string }>
}

/**
 * GET /api/admin/model-groups/[groupId]
 * Get a single provider group with its templates
 */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    await requireRole(["maintainer", "administrator", "super_admin", "creator"])

    const { groupId } = await context.params

    const group = await getProviderGroupById(groupId)
    if (!group) {
      return NextResponse.json(
        { error: "Group not found", code: ERROR_CODES.GROUP_NOT_FOUND },
        { status: 404 }
      )
    }

    // Get templates for this group
    const templates = await getGroupTemplatesForAdmin(groupId)

    return NextResponse.json({
      ...group,
      templates,
    })
  } catch (error) {
    console.error("[ADMIN] Failed to fetch model group:", error)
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
 * PUT /api/admin/model-groups/[groupId]
 * Update a provider group
 *
 * Body (all optional):
 * - modelName: string
 * - modelType: 'text' | 'image' | 'transcription' | '3d'
 * - description: string
 * - enableFailover: boolean
 * - maxFailoverAttempts: number (1-10)
 * - failoverDelayMs: number (0-5000)
 * - isActive: boolean
 * - icon: string | null
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    await requireRole(["maintainer", "administrator", "super_admin", "creator"])

    const { groupId } = await context.params

    // Check if group exists
    const existingGroup = await getProviderGroupById(groupId)
    if (!existingGroup) {
      return NextResponse.json(
        { error: "Group not found", code: ERROR_CODES.GROUP_NOT_FOUND },
        { status: 404 }
      )
    }

    const body = await request.json()
    const {
      modelName,
      modelType,
      description,
      enableFailover,
      maxFailoverAttempts,
      failoverDelayMs,
      isActive,
      isVisible,
      icon,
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
      unlockPriceUsd,
    } = body

    // Validate modelName if provided
    if (modelName !== undefined) {
      if (typeof modelName !== "string" || modelName.trim().length === 0) {
        return NextResponse.json(
          { error: "Model name cannot be empty", code: ERROR_CODES.MISSING_PARAMS },
          { status: 400 }
        )
      }

      // Check uniqueness only if name is changing
      if (modelName.trim() !== existingGroup.model_name) {
        const isAvailable = await isModelNameAvailable(modelName.trim(), groupId)
        if (!isAvailable) {
          return NextResponse.json(
            { error: "Model name already exists", code: ERROR_CODES.MISSING_PARAMS },
            { status: 400 }
          )
        }
      }
    }

    // Validate modelType if provided
    if (modelType !== undefined) {
      const validTypes = ["text", "image", "transcription", "3d"]
      if (!validTypes.includes(modelType)) {
        return NextResponse.json(
          { error: "Invalid model type", code: ERROR_CODES.MISSING_PARAMS },
          { status: 400 }
        )
      }
    }

    // Validate numeric fields
    if (maxFailoverAttempts !== undefined) {
      if (typeof maxFailoverAttempts !== "number" || maxFailoverAttempts < 1 || maxFailoverAttempts > 10) {
        return NextResponse.json(
          { error: "maxFailoverAttempts must be between 1 and 10", code: ERROR_CODES.MISSING_PARAMS },
          { status: 400 }
        )
      }
    }

    if (failoverDelayMs !== undefined) {
      if (typeof failoverDelayMs !== "number" || failoverDelayMs < 0 || failoverDelayMs > 5000) {
        return NextResponse.json(
          { error: "failoverDelayMs must be between 0 and 5000", code: ERROR_CODES.MISSING_PARAMS },
          { status: 400 }
        )
      }
    }

    // Handle description - can be string or i18n object
    let processedDescription = description
    if (description !== undefined) {
      if (typeof description === "string") {
        processedDescription = description.trim() || null
      } else if (typeof description === "object" && description !== null) {
        // i18n object - store as JSON string
        processedDescription = JSON.stringify(description)
      }
    }

    // Update the group
    const updatedGroup = await updateProviderGroup(groupId, {
      modelName: modelName?.trim(),
      modelType,
      description: processedDescription,
      enableFailover,
      maxFailoverAttempts,
      failoverDelayMs,
      isActive,
      isVisible,
      icon: icon !== undefined ? icon : undefined,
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
      unlockPriceUsd,
    })

    return NextResponse.json(updatedGroup)
  } catch (error) {
    console.error("[ADMIN] Failed to update model group:", error)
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
 * DELETE /api/admin/model-groups/[groupId]
 * Soft delete a provider group
 * Note: Templates in the group will have their group_id set to NULL
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    // Require higher permission for deletion
    await requireRole(["administrator", "super_admin", "creator"])

    const { groupId } = await context.params

    // Check if group exists
    const existingGroup = await getProviderGroupById(groupId)
    if (!existingGroup) {
      return NextResponse.json(
        { error: "Group not found", code: ERROR_CODES.GROUP_NOT_FOUND },
        { status: 404 }
      )
    }

    await deleteProviderGroup(groupId)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[ADMIN] Failed to delete model group:", error)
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
