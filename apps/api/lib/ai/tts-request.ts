/**
 * Shared TTS request parsing + validation for both `speech` (raw bytes) and
 * `speech-with-timestamps` (JSON envelope) routes, so the two never drift.
 *
 * The neutral, ElevenLabs-aligned contract (TTS is beta — no legacy aliases):
 *   - text:            `text` | OpenAI `input`
 *   - voice:           `voice`
 *   - voice mixing:    `voice_mix: [{ voice, weight }]`  (XOR with voice)
 *   - voice settings:  `voice_settings: { speed, volume, pitch, emotion }`
 *   - output:          `output_format: "mp3_44100_128"`
 *   - language:        `language`
 *   - passthrough:     `provider_options`
 *   - inline markup in text: neutral `[pause 1.5s]` / `<break>` / `[laughs]`.
 *   - strip_unknown_tags: drop unknown bracket tags (default true).
 *
 * On any validation failure it logs an `ai_error` and returns a ready `{ error }`
 * response; on success it returns the normalized model + `MiniMaxTtsParams`.
 */

import { type NextRequest, type NextResponse } from "next/server"
import { ERROR_CODES } from "@playkit/common/errors"
import { listActiveTtsVoiceIdsByOwner } from "@playkit/db"
import { logImmediately } from "@/lib/log-utils"
import { AIErrors } from "@/lib/ai/response/error-response"
import type { AIHandlerContext } from "@/lib/ai/handler/ai-handler"
import type { MiniMaxTtsParams } from "@/lib/ai/minimax-tts"
import { validateTtsVoice, validateVoiceMix } from "@/lib/ai/tts-voice-validation"
import { validateTtsSubtitle } from "@/lib/ai/tts-subtitle-validation"
import { parseOutputFormat } from "@/lib/ai/tts-output-format"
import { translateMarkup } from "@/lib/ai/tts-markup"

/** MiniMax caps a single synthesis request at < 10000 characters. */
export const MAX_TTS_CHARACTERS = 10000

export interface PreparedTts {
  model: string
  params: MiniMaxTtsParams
  /** Resolved subtitle granularity when subtitles were enabled. */
  subtitleType?: string
}

export type PrepareTtsResult = { error: NextResponse } | PreparedTts

function num(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined
}

function str(v: unknown): string | undefined {
  return typeof v === "string" && v ? v : undefined
}

/**
 * Parse + validate a TTS request. `withTimestamps` forces subtitles on (the
 * variant's whole purpose) and defaults the granularity to `word`.
 */
export async function prepareTtsRequest(
  ctx: AIHandlerContext,
  request: NextRequest,
  opts: { withTimestamps: boolean },
): Promise<PrepareTtsResult> {
  const body: Record<string, any> = ctx.requestBody ?? {}

  const fail = async (
    code: string,
    message: string,
    makeResponse: (traceId?: string) => NextResponse,
  ): Promise<{ error: NextResponse }> => {
    const traceId = await logImmediately(
      {
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "ai_error",
        details: { error: { code, message } },
      },
      request,
    )
    return { error: makeResponse(traceId || undefined) }
  }

  const model = str(body.model)
  if (!model) {
    return fail(ERROR_CODES.MISSING_PARAMS, "Model parameter is required", (t) =>
      AIErrors.missingParams("Model parameter is required", t),
    )
  }

  const rawText = str(body.input) ?? str(body.text)
  if (!rawText || !rawText.trim()) {
    return fail(
      ERROR_CODES.MISSING_PARAMS,
      "Text to synthesize is required",
      (t) => AIErrors.missingParams("Text to synthesize is required", t),
    )
  }
  if (rawText.length > MAX_TTS_CHARACTERS) {
    const msg = `Text exceeds the ${MAX_TTS_CHARACTERS}-character limit`
    return fail(ERROR_CODES.MISSING_PARAMS, msg, (t) =>
      AIErrors.missingParams(msg, t),
    )
  }

  // ----- Voice vs voice_mix (mutually exclusive) ----------------------------
  const explicitVoice = str(body.voice)
  const voiceMixRaw = Array.isArray(body.voice_mix) ? body.voice_mix : null

  let timbreWeights: MiniMaxTtsParams["timbreWeights"]
  let voiceId: string | undefined
  const ownerId = ctx.game?.owner_id
  const customVoiceIds =
    (explicitVoice || voiceMixRaw) && ownerId
      ? await listActiveTtsVoiceIdsByOwner(ownerId)
      : []

  if (voiceMixRaw) {
    if (explicitVoice) {
      return fail(
        ERROR_CODES.VOICE_MIX_CONFLICT,
        "Provide either voice or voice_mix, not both",
        (t) => AIErrors.ttsBadRequest(ERROR_CODES.VOICE_MIX_CONFLICT, undefined, t),
      )
    }
    const mixCheck = validateVoiceMix(ctx.template, voiceMixRaw, customVoiceIds)
    if (!mixCheck.valid) {
      return fail(ERROR_CODES.INVALID_VOICE_MIX, mixCheck.reason ?? "invalid voice_mix", (t) =>
        AIErrors.ttsBadRequest(
          ERROR_CODES.INVALID_VOICE_MIX,
          { reason: mixCheck.reason },
          t,
        ),
      )
    }
    timbreWeights = voiceMixRaw.map((e: any) => ({
      voice_id: e.voice,
      weight: e.weight,
    }))
  } else {
    voiceId = explicitVoice
    const voiceCheck = validateTtsVoice(ctx.template, voiceId, customVoiceIds)
    if (!voiceCheck.valid) {
      return fail(
        ERROR_CODES.INVALID_VOICE_ID,
        `Voice '${voiceCheck.voiceId}' is not a supported system or custom voice`,
        (t) => AIErrors.invalidVoiceId(voiceCheck.voiceId ?? "", t),
      )
    }
  }

  // ----- output_format → audio_setting --------------------------------------
  let audioSetting: Record<string, unknown> | undefined
  const outputFormat = str(body.output_format)
  if (outputFormat) {
    const parsed = parseOutputFormat(outputFormat)
    if (!parsed.ok) {
      return fail(ERROR_CODES.INVALID_OUTPUT_FORMAT, parsed.message, (t) =>
        AIErrors.ttsBadRequest(
          ERROR_CODES.INVALID_OUTPUT_FORMAT,
          { message: parsed.message },
          t,
        ),
      )
    }
    audioSetting = { ...parsed.audioSetting }
  }

  // ----- voice_settings (speed/volume/pitch/emotion) ------------------------
  const vs = (body.voice_settings ?? {}) as Record<string, any>
  const speed = num(vs.speed)
  const vol = num(vs.volume)
  const pitch = num(vs.pitch)
  const emotion = str(vs.emotion)

  // ----- Inline markup translation ------------------------------------------
  // Unknown bracket tags are stripped by default; `strip_unknown_tags: false`
  // keeps them verbatim.
  const markup = translateMarkup(rawText, {
    allowInterjections: ctx.template?.supports_interjections === true,
    stripUnknownTags: body.strip_unknown_tags !== false,
  })
  if (!markup.ok) {
    return fail(markup.code, markup.message, (t) =>
      AIErrors.ttsBadRequest(markup.code, { message: markup.message }, t),
    )
  }
  const text = markup.text

  // ----- Subtitles (only on the with-timestamps variant) --------------------
  const subtitleEnable = opts.withTimestamps
  const requestedType = opts.withTimestamps
    ? (str(body.subtitle_type) ?? "word")
    : undefined
  const subtitleCheck = validateTtsSubtitle(
    ctx.template,
    subtitleEnable,
    requestedType,
    { streaming: false },
  )
  if (!subtitleCheck.valid) {
    return fail(
      ERROR_CODES.SUBTITLE_NOT_SUPPORTED,
      "Subtitles are not supported for this model or granularity",
      (t) => AIErrors.subtitleNotSupported(subtitleCheck.detail, t),
    )
  }

  const params: MiniMaxTtsParams = {
    text,
    voiceId,
    timbreWeights,
    audioSetting,
    providerOptions: body.provider_options as Record<string, unknown> | undefined,
    languageBoost: str(body.language),
    emotion,
    speed,
    vol,
    pitch,
    subtitleEnable,
    subtitleType: subtitleCheck.subtitleType,
  }

  return { model, params, subtitleType: subtitleCheck.subtitleType }
}
