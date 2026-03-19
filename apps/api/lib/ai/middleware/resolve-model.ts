/**
 * AI Endpoint Model Resolution Middleware
 *
 * Handles model resolution with multi-provider support:
 * - Model rerouting
 * - Provider group weighted selection
 * - Failover alternatives
 * - Model type validation
 */

import { NextResponse } from "next/server"
import { resolveModelWithProviderSelection } from "@playkit/db"
import { logImmediately } from "@/lib/log-utils"
import { ERROR_CODES } from "@playkit/common/errors"
import { AIErrors } from "@/lib/ai/response/error-response"
import { checkModelUnlockByName } from "@playkit/db"
import type {
  PlatformModelTemplate,
  ModelProviderGroup,
  ProviderSelectionResult,
} from "@playkit/db"

export type ModelType = "chat" | "text" | "image" | "transcription" | "3d"

export interface ModelResolutionSuccess {
  success: true
  template: PlatformModelTemplate
  group: ModelProviderGroup | null
  alternatives: PlatformModelTemplate[]
  selectionReason: "direct" | "weighted" | "failover"
  originalModel: string
}

export interface ModelResolutionFailure {
  success: false
  response: NextResponse
}

export type ModelResolutionResult = ModelResolutionSuccess | ModelResolutionFailure

/**
 * Resolve a model name to a template with provider selection
 *
 * @param model - The requested model name
 * @param gameId - Game ID for logging
 * @param userId - User ID for logging
 * @param expectedType - Optional expected model type for validation
 * @param excludeIds - Template IDs to exclude (for failover)
 * @returns ModelResolutionResult with template or error response
 */
export async function resolveModel(
  model: string,
  gameId: string | null,
  userId: string,
  expectedType?: ModelType,
  excludeIds: string[] = [],
  titleId?: string | null,
): Promise<ModelResolutionResult> {
  const originalModel = model

  // 1. Resolve model with provider selection
  const providerSelection = await resolveModelWithProviderSelection(model, excludeIds)

  if (!providerSelection) {
    console.error(`[MODEL] Model not found: ${model}`)
    const traceId = await logImmediately({
      userId,
      gameId: gameId ?? undefined,
      action: "ai_error",
      details: {
        error: {
          code: ERROR_CODES.MODEL_NOT_FOUND,
          message: `Model '${model}' not found or not active`,
        },
      },
    })

    return {
      success: false,
      response: AIErrors.modelNotFound(model, traceId || undefined),
    }
  }

  const { template, group, alternatives, selectionReason } = providerSelection

  // 2. Log provider selection
  if (group) {
    console.log(
      `[MULTI-PROVIDER] Selected ${template.provider} (weight=${template.weight}) for model ${model} | Reason: ${selectionReason} | Alternatives: ${alternatives.length}`
    )
  } else if (template.model_name !== originalModel) {
    console.log(`[MODEL-REROUTE] ${originalModel} -> ${template.model_name} | Game: ${gameId}`)
  }

  // 3. Validate model is active
  if (!template.is_active) {
    console.error(`[MODEL] Model not active: ${model}`)
    const traceId = await logImmediately({
      userId,
      gameId: gameId ?? undefined,
      action: "ai_error",
      details: {
        error: {
          code: ERROR_CODES.MODEL_NOT_AVAILABLE,
          message: "Model is not currently active",
        },
      },
    })

    return {
      success: false,
      response: AIErrors.modelNotAvailable(traceId || undefined),
    }
  }

  // 4. Validate model type if expected type is specified
  if (expectedType) {
    const normalizedExpectedType = normalizeModelType(expectedType)
    const actualType = template.model_type || "unknown"

    if (actualType !== normalizedExpectedType) {
      console.error(
        `[MODEL] Type mismatch: expected ${normalizedExpectedType}, got ${actualType}`
      )
      const traceId = await logImmediately({
        userId,
        gameId: gameId ?? undefined,
        action: "ai_error",
        details: {
          error: {
            code: ERROR_CODES.INVALID_ENDPOINT,
            message: `This template is not configured for ${expectedType} generation`,
            expectedType: normalizedExpectedType,
            actualType,
          },
        },
      })

      return {
        success: false,
        response: AIErrors.invalidModelType(
          normalizedExpectedType,
          actualType,
          traceId || undefined
        ),
      }
    }
  }

  // 5. Check model unlock status (only for models in a group)
  // Use group.model_name since that's the canonical name in the database
  // Skip unlock check for direct API (no gameId)
  if (group && gameId) {
    const unlockCheck = await checkModelUnlockByName(gameId, group.model_name, titleId ? { titleId } : undefined)
    if (!unlockCheck.allowed) {
      console.error(`[MODEL] Model locked: ${group.model_name} requires unlock for game ${gameId}`)
      const traceId = await logImmediately({
        userId,
        gameId,
        action: "ai_error",
        details: {
          error: {
            code: ERROR_CODES.MODEL_LOCKED,
            message: `Model '${group.model_name}' requires unlock. Please purchase unlock to use this model.`,
            unlockPriceUsd: unlockCheck.unlockPriceUsd,
            modelGroupId: unlockCheck.modelGroupId,
          },
        },
      })

      return {
        success: false,
        response: AIErrors.modelLocked(group.model_name, unlockCheck.unlockPriceUsd ?? undefined, unlockCheck.modelGroupId ?? undefined, traceId || undefined),
      }
    }
  }

  return {
    success: true,
    template,
    group,
    alternatives,
    selectionReason,
    originalModel,
  }
}

/**
 * Normalize model type to database format
 * "chat" -> "text" (chat models are stored as "text" type)
 */
function normalizeModelType(type: ModelType): string {
  if (type === "chat") {
    return "text"
  }
  return type
}

/**
 * Get all available alternatives for failover
 */
export function getFailoverAlternatives(
  result: ModelResolutionSuccess
): PlatformModelTemplate[] {
  return result.alternatives.filter((t) => t.is_active)
}
