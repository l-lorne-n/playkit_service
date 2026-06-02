/**
 * AI Text-to-Speech (TTS) — raw-audio endpoint v2.
 *
 * Synthesizes speech via MiniMax T2A and returns **raw audio bytes** (OpenAI
 * `/audio/speech`-compatible). Multi-provider with failover. Request parsing,
 * validation, and synthesis are shared with the JSON-envelope variant at
 * `../speech-with-timestamps` (see `tts-request.ts` / `tts-core.ts`).
 *
 * Subtitles/timestamps are NOT served here — use `speech-with-timestamps`.
 */

import { type NextRequest } from "next/server"
import { updateTokenLastUsed } from "@playkit/db"
import { createCorsHeaders } from "@/lib/cors"
import {
  createAIHandler,
  createOptionsHandler,
  type AIHandlerContext,
} from "@/lib/ai/handler/ai-handler"
import { ttsContentType } from "@/lib/ai/minimax-tts"
import { prepareTtsRequest } from "@/lib/ai/tts-request"
import { synthesizeTts } from "@/lib/ai/tts-core"

export const OPTIONS = createOptionsHandler()

export const POST = createAIHandler(
  { modelType: "tts" },
  async (ctx: AIHandlerContext, request: NextRequest) => {
    const prepared = await prepareTtsRequest(ctx, request, {
      withTimestamps: false,
    })
    if ("error" in prepared) return prepared.error

    await updateTokenLastUsed(ctx.token.id)

    const { result } = await synthesizeTts(
      ctx,
      request,
      prepared.model,
      prepared.params,
    )

    const headers = new Headers(
      createCorsHeaders(["POST", "OPTIONS"], request, true),
    )
    headers.set("Content-Type", ttsContentType(result.audioFormat))
    headers.set("X-Usage-Characters", String(result.usageCharacters))
    if (result.audioLengthMs != null) {
      headers.set("X-Audio-Length-Ms", String(result.audioLengthMs))
    }

    // Copy into a standalone ArrayBuffer so the body is a clean BodyInit
    // regardless of the underlying buffer's backing store.
    const bytes = result.audio
    const ab = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer
    return new Response(ab, { status: 200, headers })
  },
)
