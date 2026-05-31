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
import type { ResolvedVariant } from "@playkit/db/model-catalog"
import { logImmediately } from "@/lib/log-utils"
import { ERROR_CODES } from "@playkit/common/errors"
import { AIErrors } from "@/lib/ai/response/error-response"
import type {
  PlatformModelTemplate,
  ModelProviderGroup,
  ProviderSelectionResult,
} from "@playkit/db"

export type ModelType = "chat" | "text" | "image" | "transcription" | "tts" | "3d"

export interface ModelResolutionSuccess {
  success: true
  template: PlatformModelTemplate
  group: ModelProviderGroup | null
  alternatives: PlatformModelTemplate[]
  selectionReason: "direct" | "weighted" | "failover"
  originalModel: string
  /**
   * Forward-compat field: the resolved catalog variant (voice clone, fine-tune,
   * LoRA, persona) selected for this request. Always `undefined` today —
   * `resolveVariant()` returns `null` until the `model_variants` table lands.
   * Callers must tolerate `undefined` here as the default.
   */
  variant?: ResolvedVariant
}

export interface ModelResolutionFailure {
  success: false
  response: NextResponse
}

export type ModelResolutionResult = ModelResolutionSuccess | ModelResolutionFailure

/**
 * Resolve a model name to a template with provider selection.
 *
 * @param model - The requested model name
 * @param gameId - Game ID for logging
 * @param userId - User ID for logging
 * @param expectedType - Optional expected model type for validation
 * @param excludeIds - Template IDs to exclude (for failover)
 * @param variantId - (Forward-compat) Optional catalog variant id from the
 *   request body. Currently a no-op: `resolveVariant()` always returns null.
 *   Threaded through so callers can light up dynamic variants without a
 *   downstream signature change once the variants table is live.
 * @returns ModelResolutionResult with template or error response
 */
export async function resolveModel(
  model: string,
  gameId: string | null,
  userId: string,
  expectedType?: ModelType,
  excludeIds: string[] = [],
  variantId?: string,
): Promise<ModelResolutionResult> {
  const originalModel = model
  // TODO(variant): resolveVariant(variantId) here once the model_variants
  // table exists. Skipped today because the stub always returns null and
  // calling it would add a wasted async hop.
  void variantId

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

  return {
    success: true,
    template,
    group,
    alternatives,
    selectionReason,
    originalModel,
    variant: undefined, // TODO(variant): populate from resolveVariant() once variants ship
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
