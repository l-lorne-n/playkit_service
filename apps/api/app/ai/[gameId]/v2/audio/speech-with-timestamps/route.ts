/**
 * AI Text-to-Speech — timestamps endpoint v2 (ElevenLabs-style variant).
 *
 * Same synthesis as `../speech`, but returns a **JSON envelope** carrying the
 * audio (base64) plus a normalized `alignment` (word/sentence timings). Sibling
 * route (hyphen) rather than a child of `speech/` because Next App Router can't
 * nest a segment under an existing leaf `speech/route.ts`.
 *
 * Subtitles are forced on here; `subtitle_type` defaults to `word`.
 */

import { type NextRequest } from "next/server"
import { updateTokenLastUsed } from "@playkit/db"
import { createCorsHeaders } from "@/lib/cors"
import {
  createAIHandler,
  createOptionsHandler,
  type AIHandlerContext,
} from "@/lib/ai/handler/ai-handler"
import { prepareTtsRequest } from "@/lib/ai/tts-request"
import { synthesizeTts } from "@/lib/ai/tts-core"
import { fetchAndBuildAlignment, type Alignment } from "@/lib/ai/tts-alignment"

export const OPTIONS = createOptionsHandler()

export const POST = createAIHandler(
  { modelType: "tts" },
  async (ctx: AIHandlerContext, request: NextRequest) => {
    const prepared = await prepareTtsRequest(ctx, request, {
      withTimestamps: true,
    })
    if ("error" in prepared) return prepared.error

    await updateTokenLastUsed(ctx.token.id)

    const { result } = await synthesizeTts(
      ctx,
      request,
      prepared.model,
      prepared.params,
    )

    // MiniMax returns subtitles as a downloadable JSON file; fetch + normalize
    // into our honest word/sentence alignment. Null (omitted) on any failure —
    // the audio is already produced.
    let alignment: Alignment | null = null
    if (result.subtitleFile) {
      alignment = await fetchAndBuildAlignment(
        result.subtitleFile,
        prepared.subtitleType ?? "word",
      )
    }

    const envelope = {
      audio_base64: Buffer.from(result.audio).toString("base64"),
      format: result.audioFormat,
      usage_characters: result.usageCharacters,
      audio_length_ms: result.audioLengthMs,
      alignment,
    }

    const headers = new Headers(
      createCorsHeaders(["POST", "OPTIONS"], request, true),
    )
    headers.set("Content-Type", "application/json")
    return new Response(JSON.stringify(envelope), { status: 200, headers })
  },
)
