/**
 * Chat Core Handler
 *
 * Shared implementation for chat endpoints:
 * - /ai/[gameId]/v2/chat (game-scoped, raw=false default)
 * - /ai/v2/chat/completions (direct API, raw=true default)
 *
 * Handles streaming/non-streaming, structured output, tool calling,
 * thinking/reasoning, failover, moderation, and response formatting.
 */

import { type NextRequest } from "next/server"
import { streamText, generateText, NoObjectGeneratedError } from "ai"
import { createChatModel, isErrorResponse } from "@/lib/ai"
import { createCorsResponse } from "@/lib/cors"
import { logImmediately } from "@/lib/log-utils"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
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

import {
  createOpenAIStreamingResponse,
  formatOpenAIResponse,
} from "@/lib/ai/response/openai-format"

export interface ChatCoreConfig {
  /** Default value for raw parameter (OpenAI format) */
  defaultRaw: boolean
}

/**
 * Core chat request handler shared by both game-scoped and direct API endpoints.
 *
 * Both endpoints use createAIHandler for auth/middleware, then call this function.
 * Differences are controlled by config and ctx.game nullability:
 * - defaultRaw: true for /ai/v2/chat/completions, false for /ai/[gameId]/v2/chat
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
    raw = config.defaultRaw,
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
          return AIErrors.moderationFlagged({ input: inputModeration }, traceId || undefined)
        }
      }
    } catch (moderationError) {
      console.error("[AI] Input moderation await failed:", moderationError)
    }
  }

  // ========== 7. Transform and filter valid messages ==========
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
    return AIErrors.invalidMessagesShape(detail, traceId || undefined)
  }

  if (validMessages.length === 0) {
    const traceId = await logImmediately({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "ai_error",
      details: { error: { code: ERROR_CODES.EMPTY_MESSAGES, message: "messages[] is empty after filtering" } },
    }, request)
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
        structuredOutputParams, raw, circuitState,
      })
    } else {
      return await executeNonStreamingChat({
        ctx, request, requestId, failoverContext, modelResult,
        validMessages, model, thinking, tools, tool_choice, useTools, useStructuredOutput,
        structuredOutputParams, raw, inputModeration, transformationsApplied, circuitState,
      })
    }
  } catch (error) {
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
  raw: boolean
  circuitState: string
}

async function executeStreamingChat(params: StreamingChatParams): Promise<Response> {
  const {
    ctx, request, requestId, failoverContext, modelResult,
    validMessages, model, thinking, tools, tool_choice, useTools, useStructuredOutput,
    structuredOutputParams, raw, circuitState,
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

  const allTemplates = [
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

      const aiParams: any = {
        model: configuredModel,
        messages: validMessages,
        experimental_telemetry: {
          isEnabled: true,
          functionId: `chat/${model}`,
          metadata: { gameId: ctx.gameId, userId: ctx.token.user_uuid },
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

      if (attemptIndex > 0) {
        console.log(`[AI-STREAM] Failover success: using ${template.provider} (attempt ${attemptIndex + 1})`)
      }

      if (raw) {
        return createOpenAIStreamingResponse(streamResult, model, requestId, { startTime: ctx.startTime })
      }
      // `sendReasoning: true` forwards the model's reasoning parts to the client
      // (default is already true in AI SDK v6, but make it explicit).
      const response = streamResult.toUIMessageStreamResponse({
        sendReasoning: true,
      })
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
    structuredOutputParams, raw, inputModeration, transformationsApplied,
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
  }

  const executeAICall = async (template: PlatformModelTemplate, abortSignal?: AbortSignal) => {
    const configuredModel = createChatModel(template, template.api_key || "")
    if (isErrorResponse(configuredModel)) {
      throw new Error("Failed to configure model")
    }

    const aiParams: any = {
      model: configuredModel,
      messages: validMessages,
      abortSignal,
      experimental_telemetry: {
        isEnabled: true,
        functionId: `chat/${model}`,
        metadata: { gameId: ctx.gameId, userId: ctx.token.user_uuid },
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

  // raw mode: clean OpenAI format (no moderation fields)
  if (raw) {
    return createCorsResponse(
      formatOpenAIResponse(result, model, { isStructuredOutput: useStructuredOutput }),
      undefined,
      undefined,
      true,
    )
  }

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
                    arguments: JSON.stringify(tc.args),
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
