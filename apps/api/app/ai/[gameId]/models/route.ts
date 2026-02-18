/**
 * Models Endpoint (Game-scoped)
 * GET /ai/[gameId]/models
 *
 * Lists available models with grouping by type.
 * Includes all models (even those requiring unlock).
 * Default: PlayKit format
 */

import { type NextRequest } from "next/server"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { authenticateRequest } from "@/lib/ai/middleware/authenticate"
import { captureApiError } from "@playkit/common/sentry"
import { getSDKInfo } from "@/lib/sdk-utils"
import { handleModelsRequest } from "@/lib/ai/handler/models-core"

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const { gameId } = await params

  try {
    // Authenticate with game context
    const authResult = await authenticateRequest(request, gameId)
    if (!authResult.success) {
      return authResult.response
    }

    // Query and return models (PlayKit format, include locked models)
    return await handleModelsRequest(request, {
      defaultRaw: false,
      excludeRequiresUnlock: false,
    })
  } catch (error) {
    console.error("[Models] Error fetching models:", error)
    await captureApiError(error, "/ai/models", "GET", { gameId }, getSDKInfo(request))

    return createCorsResponse(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "An internal error occurred while fetching models.",
        },
      },
      { status: 500 },
      request,
    )
  }
}
