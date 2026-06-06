/**
 * Models Core Handler
 *
 * Shared implementation for models listing endpoints:
 * - /ai/[gameId]/models (game-scoped, PlayKit format)
 */

import { type NextRequest } from "next/server"
import { createCorsResponse } from "@/lib/cors"
import { queryAvailableModels } from "@/lib/ai/models/query-models"

// ============================================================
// Main handler
// ============================================================

export async function handleModelsRequest(
  request: NextRequest,
): Promise<Response> {
  // Parse optional model_type filter
  const url = new URL(request.url)
  const modelType = url.searchParams.get("model_type") || undefined

  // Query models
  const models = await queryAvailableModels({
    modelType,
    includeDefaultMappings: true,
  })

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
