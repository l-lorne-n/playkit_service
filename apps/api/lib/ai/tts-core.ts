/**
 * Shared TTS synthesis: failover across the model's provider bindings, then
 * billing + usage logging + the play-status metric. Both the raw-bytes route
 * and the with-timestamps route call this and only differ in how they format
 * the returned `MiniMaxTtsResult`.
 */

import { type NextRequest } from "next/server"
import { resolveTemplateApiKey } from "@playkit/db"
import type { PlatformModelTemplate } from "@playkit/db"
import { logAfterResponse } from "@/lib/log-utils"
import { recordUsageAndCharge } from "@/lib/ai/billing/record-usage"
import {
  extractPricing,
  extractBilling,
  extractTokenLimit,
} from "@/lib/ai/billing/extract-billing-params"
import { emitPlayStatusMetric } from "@/lib/observe/emit-playstatus"
import {
  synthesizeSpeechMiniMax,
  type MiniMaxTtsParams,
  type MiniMaxTtsResult,
} from "@/lib/ai/minimax-tts"
import type { AIHandlerContext } from "@/lib/ai/handler/ai-handler"

export interface TtsSynthesis {
  result: MiniMaxTtsResult
  used: PlatformModelTemplate
}

/**
 * Run synthesis with failover, charge usage, and log. Throws on total failure
 * (the AI handler maps it to a provider-error response).
 */
export async function synthesizeTts(
  ctx: AIHandlerContext,
  request: NextRequest,
  model: string,
  params: MiniMaxTtsParams,
): Promise<TtsSynthesis> {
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
        throw new Error(`No usable API key for provider '${candidate.provider}'`)
      }
      result = await synthesizeSpeechMiniMax(candidate, apiKey.api_key, params)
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
      model: ctx.template?.model_name ?? model,
      provider: ctx.template?.provider ?? "unknown",
      startTime: ctx.startTime,
      success: false,
      errorCode: lastError instanceof Error ? lastError.name : "tts_error",
    })
    throw lastError instanceof Error
      ? lastError
      : new Error("Text-to-speech synthesis failed")
  }

  emitPlayStatusMetric({
    model: ctx.template?.model_name ?? model,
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

  logAfterResponse(
    {
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "audio_speech",
      details: {
        error: null,
        token: {
          id: ctx.token.id,
          type: ctx.token.id.startsWith("dev-") ? "developer" : "player",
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
          response_time: Date.now() - ctx.startTime,
          audio_format: result.audioFormat,
          audio_length_ms: result.audioLengthMs,
        },
      },
      billedTo: ctx.billingInfo.billedTo,
      billingMode: ctx.billingInfo.billingMode,
    },
    request,
  )

  return { result, used }
}
