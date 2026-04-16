/**
 * Machine-to-machine endpoint for listing active models.
 * Used by PlayStatus to auto-sync monitors.
 *
 * Auth: Bearer {MACHINE_VERIFICATION_TOKEN}
 */

import { type NextRequest } from "next/server"
import { createCorsResponse, handleCorsOptions } from "@/lib/cors"
import { captureApiError } from "@playkit/common/sentry"
import { queryAvailableModels } from "@/lib/ai/models/query-models"

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

export async function GET(request: NextRequest) {
  try {
    // Verify machine token
    const authHeader = request.headers.get("Authorization")
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return createCorsResponse(
        { success: false, error: "Missing or invalid Authorization header" },
        { status: 401 },
        request,
      )
    }

    const providedToken = authHeader.substring(7)
    const machineToken = process.env.MACHINE_VERIFICATION_TOKEN
    if (!machineToken) {
      return createCorsResponse(
        { success: false, error: "Server configuration error" },
        { status: 500 },
        request,
      )
    }
    if (providedToken !== machineToken) {
      return createCorsResponse(
        { success: false, error: "Invalid verification token" },
        { status: 401 },
        request,
      )
    }

    // Query active models, exclude default mappings (those are virtual)
    const models = await queryAvailableModels({
      excludeRequiresUnlock: false,
      includeDefaultMappings: false,
    })

    // Return minimal set — name + type
    const modelList = models.map((m) => ({
      name: m.name,
      type: m.type, // text | image | transcription | 3d
      series: m.series,
    }))

    return createCorsResponse(
      { success: true, models: modelList, count: modelList.length },
      { status: 200 },
      request,
    )
  } catch (error) {
    console.error("[LIST-MODELS] Error:", error)
    await captureApiError(error, "/api/service/list-models", "GET")
    return createCorsResponse(
      { success: false, error: "Internal server error" },
      { status: 500 },
      request,
    )
  }
}
