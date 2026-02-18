/**
 * OpenAI-Compatible Models Endpoint
 * GET /ai/v2/models
 *
 * Lists available models in OpenAI-compatible format.
 * Requires Developer Token authentication (no gameId).
 * Excludes models that require unlock.
 */

import { type NextRequest } from "next/server"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { authenticateWithoutGame } from "@/lib/ai/middleware/authenticate"
import { queryAvailableModels, formatModelsAsOpenAI } from "@/lib/ai/models/query-models"
import { captureApiError } from "@playkit/common/sentry"
import { getSDKInfo } from "@/lib/sdk-utils"
import { createOpenAIError } from "@/lib/ai/response/openai-format"
import { ERROR_CODES } from "@playkit/common/errors"

// CORS preflight
export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true)
}

// List available models (OpenAI format)
export async function GET(request: NextRequest) {
  try {
    // 1. Authenticate (developer token only)
    const auth = await authenticateWithoutGame(request)
    if (!auth.success) {
      return auth.response
    }

    // 2. Parse optional model_type filter
    const url = new URL(request.url)
    const modelType = url.searchParams.get("model_type") || undefined

    // 3. Query models (exclude locked models)
    const models = await queryAvailableModels({
      modelType,
      excludeRequiresUnlock: true,
      includeDefaultMappings: true,
    })

    // 4. Return in OpenAI format
    return createCorsResponse(
      formatModelsAsOpenAI(models),
      { status: 200 },
      undefined,
      true,
    )
  } catch (error) {
    console.error("[V2-MODELS] Error:", error)
    await captureApiError(error, "/ai/v2/models", "GET", {}, request ? getSDKInfo(request) : undefined)

    return createOpenAIError(
      ERROR_CODES.INTERNAL_ERROR,
      "An internal error occurred while fetching models.",
      500,
    )
  }
}
