/**
 * TTS Voices Endpoint (Game-scoped)
 * GET /ai/[gameId]/v2/audio/voices
 *
 * Lists voices available for TTS: the workspace's custom voices followed by
 * the MiniMax system voice catalog. Free endpoint — no billing.
 */

import { type NextRequest } from "next/server"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { authenticateRequest } from "@/lib/ai/middleware/authenticate"
import { captureApiError } from "@playkit/common/sentry"
import { MINIMAX_VOICE_GROUPS } from "@playkit/common/minimax-voices"
import { getSDKInfo } from "@/lib/sdk-utils"
import { listActiveTtsVoicesByOwner } from "@playkit/db"

interface VoiceEntry {
  voice_id: string
  name?: string
  description?: string
  language?: string
  kind: "custom" | "system"
}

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

    // Custom voices owned by the game's workspace
    const customRows = await listActiveTtsVoicesByOwner(authResult.game.owner_id)
    const customVoices: VoiceEntry[] = customRows.map((row) => ({
      voice_id: row.voice_id,
      name: row.name,
      ...(row.description !== null ? { description: row.description } : {}),
      kind: "custom" as const,
    }))

    // MiniMax system voice catalog
    const systemVoices: VoiceEntry[] = MINIMAX_VOICE_GROUPS.flatMap((group) =>
      group.voiceIds.map((voiceId) => ({
        voice_id: voiceId,
        language: group.language,
        kind: "system" as const,
      })),
    )

    const voices = [...customVoices, ...systemVoices]

    return createCorsResponse(
      {
        voices,
        total: voices.length,
      },
      { status: 200 },
      request,
    )
  } catch (error) {
    console.error("[Voices] Error fetching voices:", error)
    await captureApiError(error, "/ai/v2/audio/voices", "GET", { gameId }, getSDKInfo(request))

    return createCorsResponse(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "An internal error occurred while fetching voices.",
        },
      },
      { status: 500 },
      request,
    )
  }
}
