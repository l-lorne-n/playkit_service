/**
 * AI Text-to-Speech (TTS) Endpoint v2
 *
 * - Synthesizes speech from text via MiniMax T2A (model `minimax-speech-2.8-turbo`).
 * - Multi-provider: official MiniMax with the Jiekou relay as failover.
 * - Returns raw audio bytes (Content-Type per the requested format).
 *
 * MiniMax T2A is not OpenAI-shaped, so this route calls the raw adapter
 * (`synthesizeSpeechMiniMax`) directly instead of going through the AI SDK.
 */

import { type NextRequest } from "next/server"
import { resolveTemplateApiKey, updateTokenLastUsed } from "@playkit/db"
import type { PlatformModelTemplate } from "@playkit/db"
import { logAfterResponse, logImmediately } from "@/lib/log-utils"
import { ERROR_CODES } from "@playkit/common/errors"
import { validateTtsVoice } from "@/lib/ai/tts-voice-validation"
import { validateTtsSubtitle } from "@/lib/ai/tts-subtitle-validation"
import { createCorsHeaders } from "@/lib/cors"
import {
  createAIHandler,
  createOptionsHandler,
  type AIHandlerContext,
} from "@/lib/ai/handler/ai-handler"
import { AIErrors } from "@/lib/ai/response/error-response"
import { recordUsageAndCharge } from "@/lib/ai/billing/record-usage"
import {
  extractPricing,
  extractBilling,
  extractTokenLimit,
} from "@/lib/ai/billing/extract-billing-params"
import { emitPlayStatusMetric } from "@/lib/observe/emit-playstatus"
import {
  synthesizeSpeechMiniMax,
  ttsContentType,
  type MiniMaxTtsResult,
} from "@/lib/ai/minimax-tts"

/** MiniMax caps a single synthesis request at < 10000 characters. */
const MAX_TTS_CHARACTERS = 10000

export const OPTIONS = createOptionsHandler()

export const POST = createAIHandler(
  { modelType: "tts" },
  async (ctx: AIHandlerContext, request: NextRequest) => {
    const body = ctx.requestBody ?? {}
    const model = body.model as string | undefined
    // Accept OpenAI-style (`input`/`voice`) and MiniMax-style (`text`/`voice_setting`).
    const text: string | undefined =
      typeof body.input === "string" ? body.input : body.text

    if (!model) {
      const traceId = await logImmediately(
        {
          userId: ctx.token.user_uuid,
          gameId: ctx.gameId,
          action: "ai_error",
          details: {
            error: {
              code: ERROR_CODES.MISSING_PARAMS,
              message: "Model parameter is required",
            },
          },
        },
        request,
      )
      return AIErrors.missingParams(
        "Model parameter is required",
        traceId || undefined,
      )
    }

    if (!text || !text.trim()) {
      const traceId = await logImmediately(
        {
          userId: ctx.token.user_uuid,
          gameId: ctx.gameId,
          action: "ai_error",
          details: {
            error: {
              code: ERROR_CODES.MISSING_PARAMS,
              message: "Text to synthesize is required",
            },
          },
        },
        request,
      )
      return AIErrors.missingParams(
        "Text to synthesize is required",
        traceId || undefined,
      )
    }

    if (text.length > MAX_TTS_CHARACTERS) {
      const traceId = await logImmediately(
        {
          userId: ctx.token.user_uuid,
          gameId: ctx.gameId,
          action: "ai_error",
          details: {
            error: {
              code: ERROR_CODES.MISSING_PARAMS,
              message: `Text exceeds the ${MAX_TTS_CHARACTERS}-character limit`,
            },
          },
        },
        request,
      )
      return AIErrors.missingParams(
        `Text exceeds the ${MAX_TTS_CHARACTERS}-character limit`,
        traceId || undefined,
      )
    }

    // Validate the requested voice against the model's voice catalog. The
    // effective voice id is whatever the adapter will actually send:
    // `voice_setting.voice_id` wins over the top-level `voice` because the
    // adapter spreads `voice_setting` last. An empty/undefined voice falls back
    // to the model default, so validation only fires when one was provided.
    // (No custom voices today; pass the caller's registered ids here once
    // voice cloning ships — see tts-voice-validation.ts.)
    const effectiveVoiceId =
      (typeof body.voice_setting?.voice_id === "string"
        ? body.voice_setting.voice_id
        : undefined) ??
      (typeof body.voice === "string" ? body.voice : undefined)

    const voiceCheck = validateTtsVoice(ctx.template, effectiveVoiceId)
    if (!voiceCheck.valid) {
      const traceId = await logImmediately(
        {
          userId: ctx.token.user_uuid,
          gameId: ctx.gameId,
          action: "ai_error",
          details: {
            error: {
              code: ERROR_CODES.INVALID_VOICE_ID,
              message: `Voice '${voiceCheck.voiceId}' is not a supported system voice`,
            },
          },
        },
        request,
      )
      return AIErrors.invalidVoiceId(
        voiceCheck.voiceId ?? "",
        traceId || undefined,
      )
    }

    // Validate subtitle request against the model's capability and this
    // (synchronous, non-streaming) serving path. `word_streaming` is rejected
    // here because the route never sets `stream: true`.
    const subtitleEnable = body.subtitle_enable === true
    const subtitleCheck = validateTtsSubtitle(
      ctx.template,
      subtitleEnable,
      typeof body.subtitle_type === "string" ? body.subtitle_type : undefined,
      { streaming: false },
    )
    if (!subtitleCheck.valid) {
      const traceId = await logImmediately(
        {
          userId: ctx.token.user_uuid,
          gameId: ctx.gameId,
          action: "ai_error",
          details: {
            error: {
              code: ERROR_CODES.SUBTITLE_NOT_SUPPORTED,
              message: "Subtitles are not supported for this model or granularity",
            },
          },
        },
        request,
      )
      return AIErrors.subtitleNotSupported(
        subtitleCheck.detail,
        traceId || undefined,
      )
    }

    await updateTokenLastUsed(ctx.token.id)

    const audioSetting: Record<string, unknown> | undefined =
      body.audio_setting ?? undefined
    const format: string | undefined = body.response_format ?? body.format
    const mergedAudioSetting =
      format || audioSetting
        ? { ...(audioSetting ?? {}), ...(format ? { format } : {}) }
        : undefined

    const ttsParams = {
      text,
      voiceId:
        (typeof body.voice === "string" ? body.voice : undefined) ??
        (body.voice_setting?.voice_id as string | undefined),
      voiceSetting: body.voice_setting as Record<string, unknown> | undefined,
      audioSetting: mergedAudioSetting,
      languageBoost: body.language_boost as string | undefined,
      emotion: body.emotion as string | undefined,
      speed: typeof body.speed === "number" ? body.speed : undefined,
      vol: typeof body.vol === "number" ? body.vol : undefined,
      pitch: typeof body.pitch === "number" ? body.pitch : undefined,
      subtitleEnable,
      subtitleType: subtitleCheck.subtitleType,
    }

    // Failover across the model's bindings: chosen template first, then its
    // alternatives (e.g. official MiniMax → Jiekou relay).
    const candidates: PlatformModelTemplate[] = [
      ctx.template!,
      ...(ctx.alternatives ?? []),
    ].filter((t) => t && t.is_active !== false)

    let result: MiniMaxTtsResult | null = null
    let used: PlatformModelTemplate | null = null
    let lastError: unknown = null

    for (const candidate of candidates) {
      try {
        const apiKey = await resolveTemplateApiKey(candidate)
        if (!apiKey.api_key) {
          throw new Error(
            `No usable API key for provider '${candidate.provider}'`,
          )
        }
        result = await synthesizeSpeechMiniMax(
          candidate,
          apiKey.api_key,
          ttsParams,
        )
        used = candidate
        break
      } catch (error) {
        lastError = error
        console.error(
          `[TTS] provider '${candidate.provider}' failed:`,
          error instanceof Error ? error.message : error,
        )
      }
    }

    if (!result || !used) {
      emitPlayStatusMetric({
        model,
        provider: ctx.template?.provider ?? "unknown",
        startTime: ctx.startTime,
        success: false,
        errorCode:
          lastError instanceof Error ? lastError.name : "tts_error",
      })
      throw lastError instanceof Error
        ? lastError
        : new Error("Text-to-speech synthesis failed")
    }

    emitPlayStatusMetric({
      model,
      provider: used.provider,
      startTime: ctx.startTime,
      success: true,
    })

    const selectionReason =
      used.id === ctx.template?.id ? ctx.selectionReason : "failover"

    await recordUsageAndCharge({
      pricing: extractPricing(used),
      billing: extractBilling(ctx.game, ctx.token),
      tokenLimit: extractTokenLimit(ctx.token),
      usage: { characterCount: result.usageCharacters },
      modelName: model,
      modelType: "tts",
      requestId: Math.random().toString(36).substring(2, 15),
      originalModel: ctx.originalModel,
      selectionReason,
    })

    const responseTime = Date.now() - ctx.startTime
    logAfterResponse(
      {
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "audio_speech",
        details: {
          error: null,
          token: {
            id: ctx.token.id,
            type: ctx.token.token_type,
            user_uuid: ctx.token.user_uuid,
          },
          request: {
            base_url: used.base_url,
            provider: used.provider,
            actual_model: used.corresponding_model_name,
            client_model: model,
            characters: result.usageCharacters,
          },
          response: {
            model,
            status: 200,
            response_time: responseTime,
            audio_format: result.audioFormat,
            audio_length_ms: result.audioLengthMs,
          },
        },
        billedTo: ctx.billingInfo.billedTo,
        billingMode: ctx.billingInfo.billingMode,
      },
      request,
    )

    const headers = new Headers(
      createCorsHeaders(["POST", "OPTIONS"], request, true),
    )
    headers.set("Content-Type", ttsContentType(result.audioFormat))
    headers.set("X-Usage-Characters", String(result.usageCharacters))
    if (result.audioLengthMs != null) {
      headers.set("X-Audio-Length-Ms", String(result.audioLengthMs))
    }
    if (result.subtitleFile) {
      headers.set("X-Subtitle-Url", result.subtitleFile)
    }

    // Copy into a standalone ArrayBuffer so the Response body is a clean
    // BodyInit regardless of the underlying buffer's backing store.
    const bytes = result.audio
    const ab = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer
    return new Response(ab, { status: 200, headers })
  },
)
