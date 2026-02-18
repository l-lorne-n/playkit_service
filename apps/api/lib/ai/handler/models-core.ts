/**
 * Models Core Handler
 *
 * Shared implementation for models listing endpoints:
 * - /ai/[gameId]/models (game-scoped, PlayKit format)
 * - /ai/v2/models (direct API, OpenAI format)
 */

import { type NextRequest } from "next/server"
import { createCorsResponse } from "@/lib/cors"
import { queryAvailableModels, formatModelsAsOpenAI } from "@/lib/ai/models/query-models"

// ============================================================
// Configuration
// ============================================================

export interface ModelsCoreConfig {
  /** Whether to return OpenAI format (true) or PlayKit format with grouping (false) */
  defaultRaw: boolean
  /** Whether to exclude models that require unlock (true for direct API) */
  excludeRequiresUnlock: boolean
}

// ============================================================
// Main handler
// ============================================================

export async function handleModelsRequest(
  request: NextRequest,
  config: ModelsCoreConfig,
): Promise<Response> {
  // Parse optional model_type filter
  const url = new URL(request.url)
  const modelType = url.searchParams.get("model_type") || undefined

  // Query models
  const models = await queryAvailableModels({
    modelType,
    excludeRequiresUnlock: config.excludeRequiresUnlock,
    includeDefaultMappings: true,
  })

  if (config.defaultRaw) {
    // OpenAI-compatible format
    return createCorsResponse(
      formatModelsAsOpenAI(models),
      { status: 200 },
      undefined,
      true,
    )
  }

  // PlayKit format: grouped by type
  const groupedModels: Record<string, any[]> = {}
  for (const model of models) {
    const type = model.type || "text"
    if (!groupedModels[type]) {
      groupedModels[type] = []
    }
    groupedModels[type].push(model)
  }

  return createCorsResponse(
    {
      models,
      by_type: groupedModels,
      count: models.length,
    },
    { status: 200 },
    request,
  )
}
