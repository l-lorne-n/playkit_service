/**
 * AI Audio Transcription Endpoint v2
 *
 * Features:
 * - Speech-to-text transcription
 * - Multi-provider support
 * - Language detection
 * - Segment timestamps
 */

import { type NextRequest } from "next/server"
import { experimental_transcribe as transcribe } from "ai"
import { createTranscriptionModel, isErrorResponse } from "@/lib/ai"
import { createCorsResponse } from "@/lib/cors"
import { updateTokenLastUsed } from "@playkit/db"
import { logAfterResponse, logImmediately } from "@/lib/log-utils"
import { ERROR_CODES } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

import {
  createAIHandler,
  createOptionsHandler,
  type AIHandlerContext,
} from "@/lib/ai/handler/ai-handler"
import { AIErrors } from "@/lib/ai/response/error-response"
import { recordUsageAndCharge } from "@/lib/ai/billing/record-usage"
import { extractPricing, extractBilling, extractTokenLimit } from "@/lib/ai/billing/extract-billing-params"
import { emitPlayStatusMetric } from "@/lib/observe/emit-playstatus"

export const OPTIONS = createOptionsHandler()

export const POST = createAIHandler(
  { modelType: "transcription" },
  async (ctx: AIHandlerContext, request: NextRequest) => {
    const {
      model,
      audio,
      language,
      prompt,
      temperature,
      providerOptions,
    } = ctx.requestBody

    // ========== Validate required params ==========
    if (!model) {
      const traceId = await logImmediately({
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Model parameter is required" } },
      }, request)
      return AIErrors.missingParams("Model parameter is required", traceId || undefined)
    }

    // Validate audio data
    let audioData: Uint8Array | string
    if (audio) {
      if (typeof audio === "string") {
        audioData = audio
      } else if (audio instanceof Uint8Array) {
        audioData = audio
      } else {
        const traceId = await logImmediately({
          userId: ctx.token.user_uuid,
          gameId: ctx.gameId,
          action: "ai_error",
          details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Invalid audio data format" } },
        }, request)
        return AIErrors.missingParams("Invalid audio data format", traceId || undefined)
      }
    } else {
      const traceId = await logImmediately({
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Audio data is required" } },
      }, request)
      return AIErrors.missingParams("Audio data is required", traceId || undefined)
    }

    // ========== Update token last used ==========
    await updateTokenLastUsed(ctx.token.id)

    // ========== Create AI model ==========
    const modelResult = createTranscriptionModel(ctx.template!, ctx.template!.api_key!)
    if (isErrorResponse(modelResult)) {
      return modelResult as Response
    }
    const configuredModel = modelResult

    // ========== Execute transcription ==========
    try {
      const transcribeParams: any = {
        model: configuredModel,
        audio: audioData,
      }

      if (language) transcribeParams.language = language
      if (prompt) transcribeParams.prompt = prompt
      if (temperature !== undefined) transcribeParams.temperature = temperature
      if (providerOptions) transcribeParams.providerOptions = providerOptions

      const result = await transcribe(transcribeParams)

      // ========== Record usage and charge ==========
      const durationInSeconds = result.durationInSeconds || 0
      const textLength = result.text?.length || 0

      // Emit PlayStatus metric (transcribe doesn't emit AI SDK spans PlayKitSpanProcessor captures)
      emitPlayStatusMetric({
        model: ctx.template?.model_name ?? model,
        provider: ctx.template!.provider,
        startTime: ctx.startTime,
        success: true,
      })

      await recordUsageAndCharge({
        pricing: extractPricing(ctx.template!),
        billing: extractBilling(ctx.game, ctx.token),
        tokenLimit: extractTokenLimit(ctx.token),
        usage: {
          audioDurationMs: durationInSeconds * 1000,
        },
        modelName: model,
        modelType: "transcription",
        requestId: Math.random().toString(36).substring(2, 15),
        originalModel: ctx.originalModel,
        selectionReason: ctx.selectionReason,
      })

      // ========== Build response ==========
      const responseTime = Date.now() - ctx.startTime

      logAfterResponse({
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "audio_transcription",
        details: {
          error: null,
          token: {
            id: ctx.token.id,
            type: ctx.token.id.startsWith("dev-") ? "developer" : "player",
            user_uuid: ctx.token.user_uuid,
          },
          request: {
            base_url: ctx.template!.base_url,
            provider: ctx.template!.provider,
            actual_model: ctx.template!.corresponding_model_name,
            client_model: model,
            language: language,
            has_prompt: !!prompt,
          },
          response: {
            model: model,
            status: 200,
            response_time: responseTime,
            duration_seconds: durationInSeconds,
            text_length: textLength,
            language: result.language,
            has_segments: !!result.segments,
          },
        },
        billedTo: ctx.billingInfo.billedTo,
        billingMode: ctx.billingInfo.billingMode,
      }, request)

      const responseData: any = {
        text: result.text,
      }

      if (result.segments) {
        responseData.segments = result.segments
      }
      if (result.language) {
        responseData.language = result.language
      }
      if (result.durationInSeconds !== undefined) {
        responseData.durationInSeconds = result.durationInSeconds
      }

      return createCorsResponse(responseData, undefined, undefined, true)
    } catch (error) {
      emitPlayStatusMetric({
        model: ctx.template?.model_name ?? model,
        provider: ctx.template?.provider ?? "unknown",
        startTime: ctx.startTime,
        success: false,
        errorCode: error instanceof Error ? error.name : "transcribe_error",
      })

      // Handle transcription-specific errors
      if (
        error &&
        typeof error === "object" &&
        "name" in error &&
        error.name === "AI_NoTranscriptGeneratedError"
      ) {
        const traceId = await logImmediately({
          userId: ctx.token.user_uuid,
          gameId: ctx.gameId,
          action: "audio_transcription_error",
          details: {
            error: {
              code: "TRANSCRIPTION_FAILED",
              message: "message" in error ? String(error.message) : "Failed to generate transcription",
            },
          },
        }, request)

        return createCorsResponse(
          {
            error: {
              code: "TRANSCRIPTION_FAILED",
              message: "Failed to generate valid transcription",
              details: "message" in error ? String(error.message) : undefined,
              traceId: traceId || undefined,
            },
          },
          { status: 422 },
          undefined,
          true
        )
      }

      // Re-throw for the wrapper's global error handler
      throw error
    }
  }
)
