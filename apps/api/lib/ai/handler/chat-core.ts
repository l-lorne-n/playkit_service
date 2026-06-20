/**
 * Chat Core Handler
 *
 * Shared implementation for chat endpoints:
 * - /ai/[gameId]/v2/chat (game-scoped, PlayKit format)
 *
 * Handles streaming/non-streaming, structured output, tool calling,
 * thinking/reasoning, failover, moderation, and response formatting.
 */

import { type NextRequest } from "next/server"
import { streamText, generateText, NoObjectGeneratedError, createUIMessageStreamResponse, type UIMessageChunk } from "ai"
import { createChatModel, isErrorResponse } from "@/lib/ai"
import { createCorsResponse } from "@/lib/cors"
import { logImmediately } from "@/lib/log-utils"
import { ERROR_CODES, getErrorMessage, type ErrorCode } from "@playkit/common/errors"
import { classifyAIError } from "@/lib/ai/error-classifier"
import { buildByokTemplate } from "@/lib/ai/byok"
import { moderateText } from "@/lib/moderation"
import { generateUUID } from "@playkit/db"

import type { AIHandlerContext } from "./ai-handler"
import { validateWallet } from "@/lib/ai/middleware/validate-wallet"
import { resolveModel } from "@/lib/ai/middleware/resolve-model"
import { AIErrors } from "@/lib/ai/response/error-response"
import {
  convertOpenAIToolsToAISDKTools,
  buildStructuredOutputParams,
  buildThinkingProviderOptions,
  createFinishHandler,
  createErrorHandler,
  filterValidMessages,
  addStreamCorsHeaders,
  type FailoverTrackingContext,
} from "./chat-handler"

import {
  executeWithFailoverWrapper,
  getFallbackTemplate,
  type FailoverContext,
} from "./failover-wrapper"
import { getModelCircuitState } from "@/lib/ai/circuit-breaker"
import { checkSimulatedFailure } from "@/lib/ai/simulation"
import { recordProviderFailure, resolveTemplateApiKey } from "@playkit/db"
import type { PlatformModelTemplate } from "@playkit/db"
import { createTimeoutController } from "@/lib/utils/timeout-controller"

export interface ChatCoreConfig {}

/**
 * Core chat request handler shared by both game-scoped and direct API endpoints.
 *
 * Both endpoints use createAIHandler for auth/middleware, then call this function.
 * Differences are controlled by ctx.game nullability:
 * - Moderation: only runs when ctx.game is non-null and has moderation enabled
 */
export async function handleChatRequest(
  ctx: AIHandlerContext,
  request: NextRequest,
  config: ChatCoreConfig,
): Promise<Response> {
  const requestId = generateUUID()
  const failoverContext: FailoverTrackingContext = { requestId, failedAttempts: [] }

  const {
    model,
    messages,
    stream = false,
    // fix_request: accepted for backward compatibility with older clients but
    // ignored on chat — message normalization is always applied because the
    // Vercel AI SDK UserContent schema rejects un-transformed OpenAI/legacy shapes.
    fix_request: _fixRequest,
    // Advanced LLM parameters
    temperature,
    maxTokens,
    topP,
    stop,
    seed,
    presencePenalty,
    frequencyPenalty,
    // Structured output
    schema,
    output,
    schemaName,
    schemaDescription,
    enum: enumValues,
    // Tool calling
    tools,
    tool_choice,
    // Thinking
    thinking,
    // Forward-compat: optional catalog variant id (voice clone, fine-tune,
    // LoRA, persona). Threaded into resolveModel() but a no-op today.
    variant: variantId,
  } = ctx.requestBody

  // ========== 1. Validate required params ==========
  if (!model) {
    const traceId = await logImmediately({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "ai_error",
      details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Model parameter is required" } },
    }, request)
    return AIErrors.missingParams("Model parameter is required", traceId || undefined)
  }

  if (!messages || !Array.isArray(messages)) {
    const traceId = await logImmediately({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "ai_error",
      details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Messages array is required" } },
    }, request)
    return AIErrors.missingParams("Messages array is required", traceId || undefined)
  }

  // ========== 2. Validate schema params ==========
  if (schema) {
    if (output && !["object", "array", "enum", "no-schema"].includes(output)) {
      const traceId = await logImmediately({
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Invalid output type" } },
      }, request)
      return AIErrors.missingParams(
        "Invalid output type. Must be 'object', 'array', 'enum', or 'no-schema'",
        traceId || undefined
      )
    }

    if (output === "enum" && (!enumValues || !Array.isArray(enumValues) || enumValues.length === 0)) {
      const traceId = await logImmediately({
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Enum values required" } },
      }, request)
      return AIErrors.missingParams("Enum values are required for enum output type", traceId || undefined)
    }
  }

  // ========== 3. Check incompatible params ==========
  if (tools && schema) {
    const traceId = await logImmediately({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "ai_error",
      details: { error: { code: ERROR_CODES.INCOMPATIBLE_PARAMETERS, message: "Tools and schema cannot be used together" } },
    }, request)
    return AIErrors.incompatibleParams(
      "Tools and structured output cannot be used together. Use either 'tools' for tool calling or 'schema' for structured output, not both.",
      traceId || undefined
    )
  }

  // ========== 4. Input moderation (game-scoped only) ==========
  let moderationPromise: Promise<any> | null = null
  let inputModeration: { flagged: boolean; category_scores: any } | null = null

  if (ctx.game?.enable_input_moderation) {
    const userContent = messages
      .filter((msg: any) => msg.role === "user")
      .map((msg: any) => {
        if (typeof msg.content === "string") return msg.content
        if (Array.isArray(msg.content)) {
          return msg.content
            .filter((part: any) => part.type === "text")
            .map((part: any) => part.text)
            .join(" ")
        }
        return ""
      })
      .join("\n")

    if (userContent.trim()) {
      if (ctx.game.input_moderation_strategy === "error") {
        moderationPromise = moderateText(userContent).catch(err => {
          console.error("[AI] Input moderation failed:", err)
          return null
        })
      } else {
        // "log" strategy: fire-and-forget
        moderateText(userContent).then(result => {
          const flagged = result?.results[0]?.flagged || false
          if (flagged) {
            console.log("[AI] Input moderation flagged (log-only):", result?.results[0]?.categories)
          }
        }).catch(err => {
          console.error("[AI] Input moderation failed:", err)
        })
      }
    }
  }

  // ========== 5. Resolve model + Validate wallet + Circuit state (parallel) ==========
  const parallelStart = Date.now()
  console.log("[CHAT-CORE] Starting parallel: modelResolve + walletValidate + circuitState...")
  const [modelResult, walletResult, circuitState] = await Promise.all([
    resolveModel(
      model,
      ctx.game?.id || null,
      ctx.token.user_uuid,
      "chat",
      [],
      typeof variantId === "string" ? variantId : undefined,
    ),
    validateWallet(ctx.game, ctx.token),
    getModelCircuitState(model),
  ])
  console.log(`[CHAT-CORE] Parallel completed (${Date.now() - parallelStart}ms): model=${modelResult.success}, wallet=${walletResult.success}, circuit=${circuitState}`)

  if (!modelResult.success) {
    return modelResult.response
  }
  if (!walletResult.success) {
    return walletResult.response
  }

  ctx.originalModel = modelResult.originalModel
  ctx.template = modelResult.template

  // ========== 5.5 Redis Lua Balance Gate (pre-deduct) ==========
  const { preDeductBalance, estimateRequestCost, syncBalanceToRedis } = await import("@playkit/db/balance-gate")
  const { getWallet } = await import("@playkit/db/operations/unified-wallet")

  const estimatedCost = estimateRequestCost(messages, modelResult.template)
  const gateStart = Date.now()
  console.log(`[CHAT-CORE] Balance gate: estimated cost $${estimatedCost.toFixed(6)}`)

  let gateResult = await preDeductBalance(
    walletResult.walletUserId,
    estimatedCost,
    walletResult.overdraftLimit
  )

  // Fallback: Redis has no balance data → sync from DB once, then retry
  if (gateResult === "fallback") {
    console.log("[CHAT-CORE] Balance gate fallback: syncing from DB...")
    const wallet = await getWallet(walletResult.walletUserId)
    if (!wallet) {
      return AIErrors.walletNotFound(walletResult.effectiveBillingTo)
    }
    if (!wallet.is_active) {
      return AIErrors.walletSuspended(walletResult.effectiveBillingTo)
    }
    if (wallet.is_ai_blocked) {
      return AIErrors.insufficientBalance(walletResult.effectiveBillingTo)
    }
    await syncBalanceToRedis(walletResult.walletUserId, Number(wallet.balance_usd))
    gateResult = await preDeductBalance(
      walletResult.walletUserId,
      estimatedCost,
      walletResult.overdraftLimit
    )
  }

  if (gateResult === "blocked") {
    console.log(`[CHAT-CORE] Balance gate: user blocked (${Date.now() - gateStart}ms)`)
    return AIErrors.insufficientBalance(walletResult.effectiveBillingTo)
  }
  if (gateResult === "insufficient") {
    console.log(`[CHAT-CORE] Balance gate: insufficient balance (${Date.now() - gateStart}ms)`)
    return AIErrors.insufficientBalance(walletResult.effectiveBillingTo)
  }

  console.log(`[CHAT-CORE] Balance gate passed (${Date.now() - gateStart}ms): $${estimatedCost.toFixed(6)} pre-deducted`)

  // Store estimatedCost for post-adjust in onFinish callback
  ;(ctx as any)._preDeductedAmount = estimatedCost
  ;(ctx as any)._walletUserId = walletResult.walletUserId
  ;(ctx as any)._overdraftLimit = walletResult.overdraftLimit

  // ========== 5.6 Multimodal input validation ==========
  const group = modelResult.group
  const supportsImageInput = group?.supports_image_input ?? false
  // NOTE: no per-model input-image COUNT limit for text/LLM models. The shared
  // template forced a one-size cap; post-catalog each model is its own row and
  // the count cap is dropped — too-many-images is left to the upstream provider
  // to reject. `max_input_images` is still enforced on the IMAGE (edit) path.
  const supportsAudioInput = group?.supports_audio_input ?? false
  const maxInputAudios = group?.max_input_audios

  let imageCount = 0
  let audioCount = 0
  for (const msg of messages) {
    if (Array.isArray(msg.content)) {
      for (const part of msg.content) {
        if (part.type === "image" || part.type === "image_url") {
          imageCount++
        } else if (part.type === "audio" || part.type === "input_audio") {
          audioCount++
        } else if (part.type === "file" && typeof part.mediaType === "string") {
          if (part.mediaType.startsWith("image/")) imageCount++
          else if (part.mediaType.startsWith("audio/")) audioCount++
        }
      }
    }
  }

  if (imageCount > 0) {
    if (!supportsImageInput) {
      const traceId = await logImmediately({
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED, message: getErrorMessage(ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED) } },
      }, request)
      await refundPreDeduct(ctx)
      return AIErrors.imageInputNotSupported(traceId || undefined)
    }
  }

  if (audioCount > 0) {
    if (!supportsAudioInput) {
      const traceId = await logImmediately({
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.AUDIO_INPUT_NOT_SUPPORTED, message: getErrorMessage(ERROR_CODES.AUDIO_INPUT_NOT_SUPPORTED) } },
      }, request)
      await refundPreDeduct(ctx)
      return AIErrors.audioInputNotSupported(traceId || undefined)
    }
    if (maxInputAudios !== null && maxInputAudios !== undefined && audioCount > maxInputAudios) {
      const traceId = await logImmediately({
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "ai_error",
        details: {
          error: {
            code: ERROR_CODES.TOO_MANY_INPUT_AUDIOS,
            message: getErrorMessage(ERROR_CODES.TOO_MANY_INPUT_AUDIOS),
            maxAllowed: maxInputAudios,
            provided: audioCount,
          }
        },
      }, request)
      await refundPreDeduct(ctx)
      return AIErrors.tooManyInputAudios(maxInputAudios, audioCount, traceId || undefined)
    }
  }

  // ========== 6. Await input moderation result ==========
  if (moderationPromise) {
    try {
      const moderationResult = await moderationPromise
      if (moderationResult) {
        inputModeration = {
          flagged: moderationResult.results[0]?.flagged || false,
          category_scores: moderationResult.results[0]?.category_scores || {},
        }

        if (inputModeration.flagged) {
          const traceId = await logImmediately({
            userId: ctx.token.user_uuid,
            gameId: ctx.gameId,
            action: "ai_error",
            details: {
              error: { code: ERROR_CODES.MODERATION_FLAGGED, message: getErrorMessage(ERROR_CODES.MODERATION_FLAGGED) },
              moderation: { input: inputModeration },
            },
          }, request)
          await refundPreDeduct(ctx)
          return AIErrors.moderationFlagged({ input: inputModeration }, traceId || undefined)
        }
      }
    } catch (moderationError) {
      console.error("[AI] Input moderation await failed:", moderationError)
    }
  }

  // ========== 7. Transform and filter valid messages ==========
  // System-message ordering is normalized per-template at dispatch time via
  // orderMessagesForTemplate (some providers reject non-leading system messages).
  const { validMessages, transformationsApplied, invalidParts, invalidMessages: filteredInvalidMessages } =
    filterValidMessages(messages)

  if (transformationsApplied > 0) {
    console.log(
      `[CHAT] Message format auto-fixed: ${transformationsApplied} message(s) transformed from OpenAI to Vercel AI SDK format | Model: ${model}`,
      { requestId }
    )
  }

  if (invalidParts.length > 0) {
    const first = invalidParts[0]
    const detail = `messages[${first.messageIndex}].content[${first.partIndex}]: ${first.reason}` +
      (invalidParts.length > 1 ? ` (and ${invalidParts.length - 1} more invalid part(s))` : "")
    const traceId = await logImmediately({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "ai_error",
      details: { error: { code: ERROR_CODES.INVALID_MESSAGES_SHAPE, message: detail }, invalidParts },
    }, request)
    await refundPreDeduct(ctx)
    return AIErrors.invalidMessagesShape(detail, traceId || undefined)
  }

  if (filteredInvalidMessages.length > 0 && validMessages.length === 0) {
    const first = filteredInvalidMessages[0]
    const detail = `messages[${first.messageIndex}]: ${first.reason}`
    const traceId = await logImmediately({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "ai_error",
      details: { error: { code: ERROR_CODES.INVALID_MESSAGES_SHAPE, message: detail }, invalidMessages: filteredInvalidMessages },
    }, request)
    await refundPreDeduct(ctx)
    return AIErrors.invalidMessagesShape(detail, traceId || undefined)
  }

  if (validMessages.length === 0) {
    const traceId = await logImmediately({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "ai_error",
      details: { error: { code: ERROR_CODES.EMPTY_MESSAGES, message: "messages[] is empty after filtering" } },
    }, request)
    await refundPreDeduct(ctx)
    return AIErrors.emptyMessages(traceId || undefined)
  }

  const useStructuredOutput = !!schema
  const useTools = !!tools && !schema

  const structuredOutputParams = useStructuredOutput
    ? buildStructuredOutputParams({ schema, output, schemaName, schemaDescription, enumValues })
    : {}

  // ========== 8. Execute request ==========
  try {
    if (stream) {
      return await executeStreamingChat({
        ctx, request, requestId, failoverContext, modelResult,
        validMessages, model, thinking, tools, tool_choice, useTools, useStructuredOutput,
        structuredOutputParams, circuitState,
      })
    } else {
      return await executeNonStreamingChat({
        ctx, request, requestId, failoverContext, modelResult,
        validMessages, model, thinking, tools, tool_choice, useTools, useStructuredOutput,
        structuredOutputParams, inputModeration, transformationsApplied, circuitState,
      })
    }
  } catch (error) {
    // Failed after the balance gate but before billing reconciled (a thrown
    // generation/tool error) — refund the reserved pre-deduct.
    await refundPreDeduct(ctx)
    // ========== Chat-specific error handling ==========
    if (NoObjectGeneratedError.isInstance(error)) {
      const errorMessage = error instanceof Error ? error.message : String(error)
      const traceId = await logImmediately({
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "ai_error",
        details: { error: { code: "OBJECT_GENERATION_FAILED", message: errorMessage } },
      }, request)
      return AIErrors.objectGenerationFailed(errorMessage, traceId || undefined)
    }

    if (error instanceof Error) {
      if (error.name === "AI_NoSuchToolError") {
        const traceId = await logImmediately({
          userId: ctx.token.user_uuid,
          gameId: ctx.gameId,
          action: "ai_error",
          details: { error: { code: "TOOL_NOT_FOUND", message: error.message } },
        }, request)
        return AIErrors.toolNotFound(error.message, traceId || undefined)
      }

      if (error.name === "AI_InvalidToolInputError") {
        const traceId = await logImmediately({
          userId: ctx.token.user_uuid,
          gameId: ctx.gameId,
          action: "ai_error",
          details: { error: { code: "INVALID_TOOL_INPUT", message: error.message } },
        }, request)
        return AIErrors.invalidToolInput(error.message, traceId || undefined)
      }
    }

    // Re-throw for the wrapper's global error handler
    throw error
  }
}

// ========== Internal helpers ==========

/**
 * Refund the balance-gate pre-deduct when a request fails AFTER the gate reserved
 * the estimated cost but BEFORE onFinish reconciled it (all providers failed, or a
 * thrown generation/tool error). Without this the user is charged the estimate for
 * a request that produced nothing. No-op if nothing was reserved / already refunded.
 */
async function refundPreDeduct(ctx: AIHandlerContext): Promise<void> {
  const preDeducted = (ctx as any)._preDeductedAmount as number | undefined
  const walletUserId = (ctx as any)._walletUserId as string | undefined
  if (!walletUserId || !preDeducted || preDeducted <= 0) return
  ;(ctx as any)._preDeductedAmount = 0 // guard against a double refund
  try {
    const { postAdjustBalance } = await import("@playkit/db/balance-gate")
    await postAdjustBalance(walletUserId, preDeducted, 0) // actual cost 0 => full refund
    console.log(`[CHAT-CORE] Refunded pre-deduct $${preDeducted.toFixed(6)} (request failed before billing)`)
  } catch (err) {
    console.error("[CHAT-CORE] refundPreDeduct failed:", err)
  }
}

function isNativeAnthropicTemplate(template: PlatformModelTemplate): boolean {
  return template.sdk_type === "anthropic" || template.provider === "anthropic"
}

// Gemini via @ai-sdk/google (incl. aggregators like 302ai/jiekou serving it under
// sdkType "google") rejects any non-leading system message: "system messages are
// only supported at the beginning of the conversation".
function isNativeGoogleTemplate(template: PlatformModelTemplate): boolean {
  return template.sdk_type === "google" || template.provider === "google"
}

// Providers whose native APIs require all system messages to lead the conversation.
// OpenAI-compatible providers tolerate mid-conversation system turns, so leave them
// untouched (reordering would needlessly move a trailing instruction).
function requiresLeadingSystemMessages(template: PlatformModelTemplate): boolean {
  return isNativeAnthropicTemplate(template) || isNativeGoogleTemplate(template)
}

function orderMessagesForTemplate(messages: any[], template: PlatformModelTemplate): any[] {
  if (!requiresLeadingSystemMessages(template)) {
    return messages
  }

  const systemMessages: any[] = []
  const nonSystemMessages: any[] = []
  let sawNonSystem = false
  let needsReorder = false

  for (const message of messages) {
    if (message?.role === "system") {
      systemMessages.push(message)
      if (sawNonSystem) needsReorder = true
    } else {
      sawNonSystem = true
      nonSystemMessages.push(message)
    }
  }

  if (!needsReorder) {
    return messages
  }

  return [...systemMessages, ...nonSystemMessages]
}

interface StreamingChatParams {
  ctx: AIHandlerContext
  request: NextRequest
  requestId: string
  failoverContext: FailoverTrackingContext
  modelResult: any
  validMessages: any[]
  model: string
  thinking: any
  tools: any
  tool_choice: any
  useTools: boolean
  useStructuredOutput: boolean
  structuredOutputParams: any
  circuitState: string
}

async function executeStreamingChat(params: StreamingChatParams): Promise<Response> {
  const {
    ctx, request, requestId, failoverContext, modelResult,
    validMessages, model, thinking, tools, tool_choice, useTools, useStructuredOutput,
    structuredOutputParams, circuitState,
  } = params

  let selectedTemplate = modelResult.template
  let selectionReason = modelResult.selectionReason

  // circuitState already fetched in parallel (passed from handleChatRequest)
  if (circuitState === "open") {
    console.log(`[AI-STREAM] Circuit OPEN for ${model}, trying global last resort`)
    const fallbackTemplate = await getFallbackTemplate(model, "chat")

    if (fallbackTemplate) {
      selectedTemplate = fallbackTemplate
      selectionReason = "global_last_resort" as any
      console.log(`[AI-STREAM] Using global last resort: ${fallbackTemplate.model_name}`)
    } else {
      const healthyAlternative = modelResult.alternatives.find((alt: any) => alt.is_active)
      if (healthyAlternative) {
        selectedTemplate = healthyAlternative
        selectionReason = "failover" as any
        console.log(`[AI-STREAM] Using alternative: ${healthyAlternative.model_name}`)
      } else {
        console.log(`[AI-STREAM] No fallback available, using primary for half-open test`)
      }
    }
  }

  // BYOK: if this studio has a key for the model's official binding provider, try
  // it first. The streaming buffer-probe loop below fails over to our normal
  // bindings if the studio key errors before the first token — UNLESS the key is
  // exclusive, in which case it is the SOLE template (no platform fallback).
  const byok = await buildByokTemplate(modelResult.template.model_name, ctx.game?.owner_id)
  if (byok?.kind === "blocked") {
    // Exclusive key required but unusable (expired/undecryptable): fail closed.
    console.warn(`[AI-STREAM] BYOK exclusive key unavailable for ${modelResult.template.model_name}; not falling back`)
    return AIErrors.byokKeyUnavailable(requestId)
  }

  const allTemplates =
    byok?.kind === "use" && byok.exclusive
      ? [byok.template]
      : [
          ...(byok?.kind === "use" ? [byok.template] : []),
          selectedTemplate,
          ...modelResult.alternatives.filter((t: any) => t.id !== selectedTemplate.id && t.is_active),
        ]

  let lastError: Error | null = null

  for (let attemptIndex = 0; attemptIndex < allTemplates.length; attemptIndex++) {
    const template = allTemplates[attemptIndex]

    const simulation = await checkSimulatedFailure(template.id)
    if (simulation.shouldFail && simulation.error) {
      console.log(`[AI-STREAM] Simulated failure for ${template.provider}`, {
        templateId: template.id,
        mode: simulation.config?.mode,
        requestId,
        attempt: attemptIndex + 1,
      })
      await recordProviderFailure(template.id)
      lastError = simulation.error
      continue
    }

    try {
      let resolvedTemplate = template
      if (!template.api_key) {
        resolvedTemplate = await resolveTemplateApiKey(template)
      }

      const configuredModel = createChatModel(resolvedTemplate, resolvedTemplate.api_key || "")
      if (isErrorResponse(configuredModel)) {
        console.log(`[AI-STREAM] Failed to configure model for ${template.provider}`)
        await recordProviderFailure(template.id)
        continue
      }
      const aiMessages = orderMessagesForTemplate(validMessages, resolvedTemplate)

      const aiParams: any = {
        model: configuredModel,
        messages: aiMessages,
        // We own cross-provider failover (the allTemplates loop), so the AI SDK's
        // default of 2 same-provider retries just multiplies latency when a binding
        // is down — e.g. a 500 MODEL_NOT_AVAILABLE burned 3 attempts (~6s) before
        // failing over. One retry still absorbs a true transient blip.
        maxRetries: 1,
        experimental_telemetry: {
          isEnabled: true,
          functionId: `chat/${model}`,
          // playkitProvider / playkitModelName ride along as
          // ai.telemetry.metadata.* on EVERY span this call creates (incl. the
          // per-attempt ai.streamText.doStream span PlayStatus reads). Without
          // them PlayStatus attributes the metric to the AI-SDK provider id
          // (e.g. "google.generative-ai"), so it can't tell jiekou from 302ai.
          metadata: {
            gameId: ctx.gameId,
            userId: ctx.token.user_uuid,
            playkitProvider: template.provider,
            playkitModelName: template.model_name,
          },
        },
      }

      const providerOptions = buildThinkingProviderOptions(thinking, template)
      if (providerOptions) {
        aiParams.providerOptions = providerOptions
      }

      if (useTools) {
        aiParams.tools = convertOpenAIToolsToAISDKTools(tools)
        if (tool_choice) {
          aiParams.toolChoice = tool_choice
        }
      }

      ctx.template = resolvedTemplate
      ctx.selectionReason = attemptIndex === 0 ? selectionReason : "failover" as any

      const timeout = createTimeoutController(ctx.startTime, `streamText attempt #${attemptIndex + 1}`)

      // Capture active OTEL span before streamText — it won't be active in onFinish
      const { trace: traceApi } = await import("@opentelemetry/api")
      const capturedSpan = traceApi.getActiveSpan()

      const streamParams = {
        ...aiParams,
        ...(useStructuredOutput ? structuredOutputParams : {}),
        abortSignal: timeout.signal,
        onFinish: createFinishHandler(ctx, request, {
          model,
          messages: validMessages,
          isStructuredOutput: useStructuredOutput,
          hasTools: useTools && !useStructuredOutput,
          isStreaming: true,
          failoverContext,
          capturedSpan: capturedSpan || undefined,
        }, timeout.cleanup),
        onError: createErrorHandler(ctx, request, { model, messages: validMessages, failoverContext }, timeout.cleanup),
      }

      const streamResult = streamText(streamParams)

      // Mask raw provider errors that surface mid-stream (e.g. a supplier's
      // "Insufficient Balance" / auth / 5xx) behind a classified, user-safe
      // message: never leak provider or billing internals to the game client.
      const maskError = (error: unknown): string => {
        const e = error instanceof Error ? error : new Error(String(error))
        // classifyAIError().code is a broad string; getErrorMessage falls back
        // gracefully for any code not in the map (we then use the generic message).
        return getErrorMessage(classifyAIError(e).code as ErrorCode) || "The model request failed. Please try again."
      }

      // Buffer-probe before committing the HTTP response. streamText is LAZY: the
      // upstream request fires when this stream is first consumed. We pull UI parts
      // until either the first CONTENT/PROGRESS part (the provider started
      // responding) or a terminal ERROR before any content (the provider failed
      // immediately). Probing here lets us FAIL OVER to the next provider before
      // any bytes reach the client. A streamed Response cannot be retried once
      // returned, which is why the previous code could never fail over a stream.
      const uiStream = streamResult.toUIMessageStream({ sendReasoning: true, onError: maskError })
      const reader = uiStream.getReader()
      const buffered: UIMessageChunk[] = []
      let sawContent = false
      let sawError = false
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done || value === undefined) break
          buffered.push(value)
          const partType = (value as { type?: string }).type
          if (partType === "error") { sawError = true; break }
          // Anything past the universal openers means the provider is producing.
          if (partType !== "start" && partType !== "start-step") { sawContent = true; break }
        }
      } catch (probeErr) {
        sawError = true
        lastError = probeErr instanceof Error ? probeErr : new Error(String(probeErr))
      }

      if (sawError && !sawContent) {
        // Real failure before the first token. streamText's onError
        // (createErrorHandler) already recorded the provider failure; retire this
        // stream and try the next provider.
        try { await reader.cancel() } catch { /* already closed */ }
        console.warn(`[AI-STREAM] ${template.provider} failed before first token — failing over`, {
          templateId: template.id, attempt: attemptIndex + 1, requestId,
        })
        if (attemptIndex < allTemplates.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 500))
        }
        continue
      }

      if (attemptIndex > 0) {
        console.log(`[AI-STREAM] Failover success: streaming from ${template.provider} (attempt ${attemptIndex + 1})`)
      }

      // Re-emit the buffered parts, then stream the remainder from the same reader.
      const reconstructed = new ReadableStream<UIMessageChunk>({
        start(controller) {
          for (const chunk of buffered) controller.enqueue(chunk)
        },
        async pull(controller) {
          const { done, value } = await reader.read()
          if (done || value === undefined) controller.close()
          else controller.enqueue(value)
        },
        async cancel(reason) {
          try { await reader.cancel(reason) } catch { /* already closed */ }
        },
      })

      const response = createUIMessageStreamResponse({ stream: reconstructed })
      addStreamCorsHeaders(response)
      return response

    } catch (error) {
      console.error(`[AI-STREAM] Pre-stream error for ${template.provider}:`, {
        error: error instanceof Error ? error.message : String(error),
        templateId: template.id,
        attempt: attemptIndex + 1,
        requestId,
      })
      await recordProviderFailure(template.id)
      lastError = error instanceof Error ? error : new Error(String(error))

      if (attemptIndex < allTemplates.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 500))
      }
      continue
    }
  }

  // Every provider failed before producing a token — refund the reserved
  // pre-deduct (onFinish never fired) so the user isn't charged for nothing.
  await refundPreDeduct(ctx)
  return AIErrors.allProvidersFailed(requestId)
}

interface NonStreamingChatParams extends StreamingChatParams {
  inputModeration: { flagged: boolean; category_scores: any } | null
  transformationsApplied: number
}

async function executeNonStreamingChat(params: NonStreamingChatParams): Promise<Response> {
  const {
    ctx, request, requestId, failoverContext, modelResult,
    validMessages, model, thinking, tools, tool_choice, useTools, useStructuredOutput,
    structuredOutputParams, inputModeration, transformationsApplied,
  } = params

  const failoverCtx: FailoverContext = {
    gameId: ctx.gameId,
    userId: ctx.token.user_uuid,
    requestId,
    startTime: ctx.startTime,
    modelType: "text",
    originalModel: model,
    billingInfo: ctx.billingInfo,
    requestBody: ctx.requestBody,
    ownerId: ctx.game?.owner_id ?? null,
  }

  const executeAICall = async (template: PlatformModelTemplate, abortSignal?: AbortSignal) => {
    const configuredModel = createChatModel(template, template.api_key || "")
    if (isErrorResponse(configuredModel)) {
      throw new Error("Failed to configure model")
    }
    const aiMessages = orderMessagesForTemplate(validMessages, template)

    const aiParams: any = {
      model: configuredModel,
      messages: aiMessages,
      abortSignal,
      // Failover across providers is handled by executeWithFailoverWrapper; cap the
      // AI SDK's own same-provider retries so a down binding fails over fast.
      maxRetries: 1,
      experimental_telemetry: {
        isEnabled: true,
        functionId: `chat/${model}`,
        // Real supplier + canonical model so PlayStatus attributes the per-attempt
        // metric to jiekou/302ai/etc. rather than the AI-SDK provider id.
        metadata: {
          gameId: ctx.gameId,
          userId: ctx.token.user_uuid,
          playkitProvider: template.provider,
          playkitModelName: template.model_name,
        },
      },
    }

    const providerOptions = buildThinkingProviderOptions(thinking, template)
    if (providerOptions) {
      aiParams.providerOptions = providerOptions
    }

    if (useTools) {
      aiParams.tools = convertOpenAIToolsToAISDKTools(tools)
      if (tool_choice) {
        aiParams.toolChoice = tool_choice
      }
    }

    if (useStructuredOutput) {
      return await generateText({
        ...aiParams,
        ...structuredOutputParams,
      })
    }

    return await generateText(aiParams)
  }

  const failoverResult = await executeWithFailoverWrapper(
    failoverCtx,
    modelResult,
    executeAICall,
    {
      maxAttempts: 3,
      delayMs: 500,
      enableCircuitBreaker: true,
      enableGlobalLastResort: true,
    }
  )

  if (!failoverResult.success) {
    await refundPreDeduct(ctx)
    return failoverResult.response
  }

  const result = failoverResult.result
  ctx.template = failoverResult.template
  ctx.selectionReason = failoverResult.selectionReason

  failoverContext.failedAttempts = failoverResult.failedAttempts
  failoverContext.wasFailover = failoverResult.attemptCount > 1

  const finishHandler = createFinishHandler(ctx, request, {
    model,
    messages: validMessages,
    isStructuredOutput: useStructuredOutput,
    hasTools: useTools,
    isStreaming: false,
    failoverContext,
  })
  await finishHandler(result)

  // ========== Output moderation (game-scoped only, non-streaming only) ==========
  let outputModeration: { flagged: boolean; category_scores: any } | null = null
  if (ctx.game?.enable_output_moderation && result.text) {
    try {
      const outputModerationResult = await moderateText(result.text)
      outputModeration = {
        flagged: outputModerationResult.results[0]?.flagged || false,
        category_scores: outputModerationResult.results[0]?.category_scores || {},
      }

      if (outputModeration.flagged && ctx.game.output_moderation_strategy === "error") {
        const traceId = await logImmediately({
          userId: ctx.token.user_uuid,
          gameId: ctx.gameId,
          action: "ai_error",
          details: {
            error: { code: ERROR_CODES.OUTPUT_MODERATION_FLAGGED, message: getErrorMessage(ERROR_CODES.OUTPUT_MODERATION_FLAGGED) },
            moderation: {
              ...(inputModeration && { input: inputModeration }),
              output: outputModeration,
            },
          },
        }, request)
        return AIErrors.outputModerationFlagged(
          { ...(inputModeration && { input: inputModeration }), output: outputModeration },
          traceId || undefined
        )
      }
    } catch (moderationError) {
      console.error("[AI] Output moderation failed:", moderationError)
    }
  }

  // ========== Build response ==========
  const moderationInfo =
    inputModeration || outputModeration
      ? {
          moderation: {
            ...(inputModeration && { input: inputModeration }),
            ...(outputModeration && { output: outputModeration }),
          },
        }
      : {}

  // PlayKit format
  if (useStructuredOutput) {
    const structuredResponseData: any = {
      id: result.response?.id || `chatcmpl-${Date.now()}`,
      object: "chat.completion",
      created: Math.floor((result.response?.timestamp?.getTime() || Date.now()) / 1000),
      model,
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify(result.output),
          },
          finish_reason: result.finishReason,
        },
      ],
      usage: {
        prompt_tokens: result.usage?.inputTokens || 0,
        completion_tokens: result.usage?.outputTokens || 0,
        total_tokens: result.usage?.totalTokens || 0,
      },
      ...moderationInfo,
    }

    if (transformationsApplied > 0) {
      structuredResponseData.message_format_fixed = {
        count: transformationsApplied,
        description: `${transformationsApplied} message(s) auto-transformed from OpenAI format to Vercel AI SDK format`,
      }
    }

    return createCorsResponse(structuredResponseData, undefined, undefined, true)
  }

  // Standard PlayKit response
  const responseData: any = {
    id: result.response?.id || `chatcmpl-${Date.now()}`,
    object: "chat.completion",
    created: Math.floor((result.response?.timestamp?.getTime() || Date.now()) / 1000),
    model,
    choices: [
      {
        index: 0,
        message: {
          role: "assistant",
          content: result.text || "",
          // OpenAI/DeepSeek-compatible reasoning passthrough (only when the
          // model emitted thinking).
          ...(result.reasoningText
            ? { reasoning_content: result.reasoningText }
            : {}),
          ...(result.toolCalls && result.toolCalls.length > 0
            ? {
                tool_calls: result.toolCalls.map((tc: any) => ({
                  id: tc.toolCallId,
                  type: "function",
                  function: {
                    name: tc.toolName,
                    // AI SDK v5 names the tool input `input`; older builds used
                    // `args`. Read both and always emit a JSON string — never
                    // `undefined` (JSON.stringify(undefined) is undefined, which
                    // would drop `arguments` from the serialized response and
                    // break OpenAI-compatible clients calling JSON.parse on it).
                    arguments: JSON.stringify(tc.input ?? tc.args ?? {}),
                  },
                })),
              }
            : {}),
        },
        finish_reason: result.finishReason,
      },
    ],
    usage: {
      prompt_tokens: result.usage?.inputTokens || 0,
      completion_tokens: result.usage?.outputTokens || 0,
      total_tokens: result.usage?.totalTokens || 0,
    },
    ...moderationInfo,
  }

  if (transformationsApplied > 0) {
    responseData.message_format_fixed = {
      count: transformationsApplied,
      description: `${transformationsApplied} message(s) auto-transformed from OpenAI format to Vercel AI SDK format`,
    }
  }

  return createCorsResponse(responseData, undefined, undefined, true)
}
