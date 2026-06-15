/**
 * Chat Handler Utilities
 *
 * Provides helper functions for chat endpoints:
 * - OpenAI tools format conversion
 * - Finish handler factory
 * - AI SDK parameter building
 * - Thinking/reasoning configuration
 * - Failover event recording
 */

import { jsonSchema, Output } from "ai"
import { trace } from "@opentelemetry/api"
import { recordUsageAndChargeAsync } from "@/lib/ai/billing/record-usage"
import { extractPricing, extractBilling, extractTokenLimit } from "@/lib/ai/billing/extract-billing-params"
import { calculateBillingUsd } from "@/lib/billing-utils"
import { type NextRequest, after } from "next/server"
import { logAfterResponse } from "@/lib/log-utils"
import { type Effort, type ThinkingConfig, effortToBudgetTokens, resolveEffort } from "@/lib/ai/types"
import { getProviderById } from "@playkit/db/model-catalog"
import { recordProviderSuccessAsync, recordProviderFailureAsync } from "@playkit/db"
import { recordFailoverEventAsync, type FailedProviderAttempt } from "@playkit/db"
import { classifyAIError } from "@/lib/ai/error-classifier"
import type { AIHandlerContext } from "./ai-handler"

/**
 * Convert OpenAI tools format to AI SDK format
 */
export function convertOpenAIToolsToAISDKTools(openAITools: any[]): Record<string, any> {
  if (!openAITools || openAITools.length === 0) return {}

  const aiSDKTools: Record<string, any> = {}

  for (const openAITool of openAITools) {
    if (openAITool.type !== "function" || !openAITool.function) {
      console.warn("[AI] Skipping invalid tool (not OpenAI format):", openAITool)
      continue
    }

    const { name, description, parameters } = openAITool.function

    if (!name || !parameters) {
      console.warn("[AI] Skipping tool without name or parameters:", openAITool)
      continue
    }

    aiSDKTools[name] = {
      description: description || `Tool: ${name}`,
      inputSchema: jsonSchema(parameters),
    }
  }

  return aiSDKTools
}

/**
 * Build structured output parameters using AI SDK Output API
 */
export function buildStructuredOutputParams(options: {
  schema?: any
  output?: "object" | "array" | "enum" | "no-schema"
  schemaName?: string
  schemaDescription?: string
  enumValues?: string[]
}): any {
  const { schema, output, schemaName, schemaDescription, enumValues } = options

  if (!schema) return {}

  if (output === "enum") {
    return {
      output: Output.choice({
        ...(schemaName && { name: schemaName }),
        ...(schemaDescription && { description: schemaDescription }),
        options: enumValues || [],
      }),
    }
  }

  if (output === "no-schema") {
    return {
      output: Output.json({
        ...(schemaName && { name: schemaName }),
        ...(schemaDescription && { description: schemaDescription }),
      }),
    }
  }

  if (output === "array") {
    return {
      output: Output.array({
        ...(schemaName && { name: schemaName }),
        ...(schemaDescription && { description: schemaDescription }),
        element: jsonSchema(schema),
      }),
    }
  }

  // Default: object
  return {
    output: Output.object({
      ...(schemaName && { name: schemaName }),
      ...(schemaDescription && { description: schemaDescription }),
      schema: jsonSchema(schema),
    }),
  }
}

/**
 * Build thinking/reasoning provider options from the canonical `effort`,
 * dispatched by the template's **sdkType** (and, for the Vercel AI Gateway, the
 * upstream creator inferred from the model id `creator/model`). Each branch also
 * enables RETURNING reasoning text so the client can receive `reasoning_content`.
 *
 * Why sdkType and not the raw provider string: Claude/Gemini route via
 * `gateway` or the Highway native providers (`highway-anthropic`/`highway-gemini`),
 * so the old `provider === "anthropic"` check never matched and thinking was a
 * silent no-op for them.
 */
export function buildThinkingProviderOptions(
  thinking: ThinkingConfig | undefined,
  template: {
    provider: string
    corresponding_model_name: string
    sdk_type?: string | null
  },
): any {
  // Mirror providers.ts:getSdkType — prefer the BINDING-level sdkType override
  // (multi-protocol aggregators like jiekou/302ai serve a Claude/Gemini model
  // under sdkType "anthropic"/"google" while their provider default is
  // "openai-compatible"). Using the provider default here would mis-dispatch and
  // silently drop thinking on those (primary) routes.
  const sdkType =
    template.sdk_type ??
    getProviderById(template.provider)?.sdkType ??
    template.provider
  const modelId = template.corresponding_model_name
  const isGemini3 = /(^|\/)gemini-3/i.test(modelId)

  // Resolve the effort to apply:
  //   - explicit `effort`              → use it
  //   - `enabled:true` without a level → weakest non-zero effort (`minimal`)
  //   - UNSPECIFIED or `enabled:false` → OFF
  //
  // Why default OFF rather than `minimal`: this is load-bearing for Gemini 2.5/3.
  // Omitting thinkingConfig does NOT mean "no thinking" — the model falls back to
  // its HEAVY default dynamic budget (measured 5–30s of silent thinking before the
  // first token = the "fake streaming" burst). And measurements show ANY non-zero
  // budget — even `minimal` (1024) — still costs ~6–8s TTFT; only an explicit
  // budget 0 streams immediately. So we always pin an explicit config, defaulting
  // to 0 (off) unless the client opts into a thinking level.
  const effort: Effort =
    thinking?.enabled === false
      ? "off"
      : (resolveEffort(thinking) ?? (thinking?.enabled === true ? "minimal" : "off"))
  const on = effort !== "off"

  // Map the `off|minimal..max` enum onto each provider's native scale. OpenAI and
  // Gemini 3 cannot fully disable reasoning, so "off" floors to their lowest
  // ("minimal" / "low") — gpt-5 rejects reasoningEffort:"none", and "minimal" is
  // already fast (~1.1s vs ~26s at its silent default). "max" caps to the top.
  const openaiReasoningEffort = (e: Effort) =>
    e === "off" ? "minimal" : e === "max" ? "xhigh" : e
  // Gemini 3 thinkingLevel: minimal | low | medium | high (it has no "off" —
  // thinking can't be fully disabled; "minimal" is the closest). "max" caps to
  // "high". Per ai.google.dev/gemini-api/docs/gemini-3.
  const geminiLevel = (e: Effort): string =>
    e === "off" ? "minimal" : e === "max" ? "high" : e

  // Always emit an EXPLICIT instruction per provider (never omit) so a
  // reason-by-default model can't silently run its heavy default. When ON, also
  // surface reasoning so the think phase is visible content, not dead air.
  // Anthropic: explicit { type: "disabled" } for OFF (don't trust omit).
  const anthropic = () =>
    on
      ? { anthropic: { thinking: { type: "enabled", budgetTokens: effortToBudgetTokens(effort) } } }
      : { anthropic: { thinking: { type: "disabled" } } }
  // `reasoningSummary` makes the model emit visible reasoning text. Only safe on
  // first-party / gateway OpenAI; third-party openai-compatible shims may reject it.
  const openai = (opts: { summary: boolean; pinOff: boolean }) => {
    if (!on && !opts.pinOff) return undefined
    return {
      openai: {
        reasoningEffort: openaiReasoningEffort(effort),
        ...(on && opts.summary ? { reasoningSummary: "auto" } : {}),
      },
    }
  }
  // Gemini ALWAYS gets an explicit thinkingConfig — never omit (omission = heavy
  // default). OFF → thinkingBudget 0 (2.5) / lowest thinkingLevel "low" (Gemini 3
  // cannot fully disable thinking).
  const google = () => {
    // Gemini 3 (all) and Gemini 2.5 Pro REQUIRE thinking: sending thinkingBudget:0
    // errors with "Budget 0 is invalid. This model only works in thinking mode."
    // Floor their "off" to a minimal budget (and surface the short reasoning so
    // it is not dead air). Gemini 2.5 Flash / Flash-Lite CAN disable (budget 0).
    const cannotDisable = isGemini3 || /gemini-[\d.]+-pro/i.test(modelId)
    const surface = on || cannotDisable
    return {
      google: {
        thinkingConfig: isGemini3
          ? { thinkingLevel: geminiLevel(effort), includeThoughts: surface }
          : {
              thinkingBudget: on
                ? effortToBudgetTokens(effort)
                : cannotDisable
                  ? effortToBudgetTokens("minimal")
                  : 0,
              includeThoughts: surface,
            },
      },
    }
  }

  switch (sdkType) {
    case "anthropic":
      return anthropic()
    case "google":
      return google()
    case "openai":
      return openai({ summary: true, pinOff: true })
    case "openai-compatible":
      return openai({ summary: false, pinOff: false })
    case "gateway": {
      const creator = modelId.split("/")[0]?.toLowerCase()
      if (creator === "anthropic") return anthropic()
      if (creator === "google") return google()
      if (creator === "openai") return openai({ summary: true, pinOff: true })
      return undefined
    }
    // deepseek-reasoner reasons natively and emits reasoning by default — no
    // provider option needed (and it exposes no budget knob to pin).
    default:
      return undefined
  }
}

/**
 * Extended context with failover tracking
 */
export interface FailoverTrackingContext {
  requestId?: string
  failedAttempts?: FailedProviderAttempt[]
  wasFailover?: boolean
}

/**
 * Create onFinish callback for AI SDK streamText/generateText
 */
export function createFinishHandler(ctx: AIHandlerContext, request: NextRequest, options: {
  model: string
  messages: any[]
  isStructuredOutput: boolean
  hasTools: boolean
  isStreaming: boolean
  failoverContext?: FailoverTrackingContext
  capturedSpan?: import("@opentelemetry/api").Span
}, onCleanup?: () => void) {
  return async (result: any) => {
    if (onCleanup) onCleanup()
    const { usage, finishReason, response } = result
    const finalResponseTime = Date.now() - ctx.startTime

    // Record provider success for health tracking (async, non-blocking)
    if (ctx.template) {
      recordProviderSuccessAsync(ctx.template.id, finalResponseTime)
    }

    // Record failover event if there were previous failures (async, non-blocking)
    if (options.failoverContext?.failedAttempts?.length) {
      recordFailoverEventAsync({
        requestId: options.failoverContext.requestId || response?.id || `chat-${Date.now()}`,
        gameId: ctx.gameId,
        originalModel: ctx.originalModel || options.model,
        actualModel: ctx.template?.model_name || options.model,
        modelType: "text",
        eventType: "provider_failover",
        failedProviders: options.failoverContext.failedAttempts,
        success: true,
        totalAttempts: options.failoverContext.failedAttempts.length + 1,
        totalLatencyMs: finalResponseTime,
      })
    }

    // Inject PlayKit attributes into OTEL span
    const activeSpan = options.capturedSpan ?? trace.getActiveSpan()
    if (activeSpan && ctx.template) {
      const pricing = extractPricing(ctx.template)
      const billing = extractBilling(ctx.game, ctx.token)
      const cost = calculateBillingUsd({
        inputCostUsdPerMtok: pricing.inputCostUsdPerMtok,
        outputCostUsdPerMtok: pricing.outputCostUsdPerMtok,
        usdCostPerCall: pricing.usdCostPerCall,
        billingMode: pricing.billingMode,
        billingEnabled: pricing.billingEnabled,
        discountRate: billing.discountRate,
        promptTokens: usage?.inputTokens || 0,
        completionTokens: usage?.outputTokens || 0,
        callCount: 1,
      })
      activeSpan.setAttribute("playkit.request_id", options.failoverContext?.requestId || "")
      activeSpan.setAttribute("playkit.game_id", ctx.gameId || "")
      // Canonical catalogue model name (e.g. "claude-opus-4.8"). PlayStatus keys
      // monitors off this; ai.model.id holds the provider-specific
      // corresponding_model_name (e.g. "claude-opus-4-8"), which would never match.
      activeSpan.setAttribute("playkit.model_name", ctx.template.model_name)
      activeSpan.setAttribute("playkit.user_id", ctx.token.user_uuid)
      activeSpan.setAttribute("playkit.cost.total_usd", cost.totalCostUsd)
      activeSpan.setAttribute("playkit.cost.tokens_usd", cost.tokenCostUsd)
      activeSpan.setAttribute("playkit.cost.calls_usd", cost.callCostUsd)
      activeSpan.setAttribute("playkit.provider", ctx.template.provider)
      activeSpan.setAttribute("playkit.failover.attempts", options.failoverContext?.failedAttempts?.length || 0)
      activeSpan.setAttribute("playkit.failover.reason", ctx.selectionReason || "direct")
    }

    // Record usage and charge (async, non-blocking)
    recordUsageAndChargeAsync({
      pricing: extractPricing(ctx.template!),
      billing: {
        ...extractBilling(ctx.game, ctx.token),
        preDeductedAmount: (ctx as any)._preDeductedAmount,
        overdraftLimit: (ctx as any)._overdraftLimit,
      },
      tokenLimit: extractTokenLimit(ctx.token),
      usage: {
        inputTokens: usage?.inputTokens || 0,
        outputTokens: usage?.outputTokens || 0,
        totalTokens: usage?.totalTokens || 0,
      },
      modelName: options.model,
      modelType: "chat",
      finishReason,
      requestId: options.failoverContext?.requestId || response?.id,
      originalModel: ctx.originalModel,
      selectionReason: ctx.selectionReason,
      // Failover metadata
      failoverAttempts: options.failoverContext?.failedAttempts?.length,
      failedProviders: options.failoverContext?.failedAttempts?.map(a => a.provider),
      wasGlobalLastResort: ctx.selectionReason === "global_last_resort" as any,
    })

    // Determine log action
    let logAction = "ai_completion"
    if (options.isStructuredOutput) {
      logAction = "ai_structured_completion"
    } else if (options.hasTools && result.toolCalls?.length > 0) {
      logAction = "ai_tool_completion"
    }

    // Log after response (async, non-blocking)
    logAfterResponse({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: logAction,
      requestId: options.failoverContext?.requestId,
      details: {
        error: null,
        token: {
          id: ctx.token.id,
          type: ctx.token.id.startsWith("dev-") ? "developer" : "player",
          user_uuid: ctx.token.user_uuid,
        },
        request: {
          base_url: ctx.template!.base_url,
          messages: options.messages,
          provider: ctx.template!.provider,
          actual_model: ctx.template!.corresponding_model_name,
          client_model: options.model,
          other_params: ctx.requestBody,
          message_count: Array.isArray(options.messages) ? options.messages.length : 0,
          is_streaming: options.isStreaming,
          has_schema: options.isStructuredOutput,
          has_tools: options.hasTools,
        },
        response: {
          id: response?.id || `chatcmpl-${Date.now()}`,
          model: options.model,
          usage: {
            prompt_tokens: usage?.inputTokens || 0,
            completion_tokens: usage?.outputTokens || 0,
            total_tokens: usage?.totalTokens || 0,
          },
          status: 200,
          finish_reason: finishReason,
          response_time: finalResponseTime,
          text_length: result.text?.length,
          tool_calls: result.toolCalls,
        },
      },
      billedTo: ctx.billingInfo.billedTo,
      billingMode: ctx.billingInfo.billingMode,
    }, request)

    // Flush OTEL span processors to ensure data is sent before serverless instance dies
    after(async () => {
      try {
        const { trace: traceApi } = await import("@opentelemetry/api")
        const provider = traceApi.getTracerProvider()
        if ("forceFlush" in provider) {
          await (provider as any).forceFlush()
        }
      } catch (err) {
        console.error("[OTEL] forceFlush failed:", err)
      }
    })
  }
}

/**
 * Create onError callback for AI SDK streamText
 */
export function createErrorHandler(ctx: AIHandlerContext, request: NextRequest, options: {
  model: string
  messages: any[]
  failoverContext?: FailoverTrackingContext
}, onCleanup?: () => void) {
  return async ({ error }: { error: Error }) => {
    if (onCleanup) onCleanup()
    const errorTime = Date.now() - ctx.startTime
    console.error(`[AI] Error in model ${options.model}:`, error)

    // Use error classifier for consistent categorization
    const classified = classifyAIError(error)

    // Record provider failure for health tracking (async, non-blocking)
    if (ctx.template) {
      recordProviderFailureAsync(ctx.template.id)
    }

    // Record failover event for this error
    const failedAttempt: FailedProviderAttempt = {
      templateId: ctx.template?.id || "unknown",
      provider: ctx.template?.provider || "unknown",
      modelName: ctx.template?.model_name || options.model,
      error: classified.message,
      errorCode: classified.code,
      latencyMs: errorTime,
      timestamp: Date.now(),
    }

    const allFailedAttempts = [
      ...(options.failoverContext?.failedAttempts || []),
      failedAttempt,
    ]

    // Record failover event (async, non-blocking)
    recordFailoverEventAsync({
      requestId: options.failoverContext?.requestId || `chat-${Date.now()}`,
      gameId: ctx.gameId,
      originalModel: ctx.originalModel || options.model,
      actualModel: ctx.template?.model_name || options.model,
      modelType: "text",
      eventType: "all_failed",
      failedProviders: allFailedAttempts,
      success: false,
      totalAttempts: allFailedAttempts.length,
      totalLatencyMs: errorTime,
    })

    const errorCode = classified.code

    logAfterResponse({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "ai_error",
      details: {
        error: {
          message: error.message,
          response_time: errorTime,
          error_code: errorCode,
        },
        token: {
          id: ctx.token.id,
          type: ctx.token.id.startsWith("dev-") ? "developer" : "player",
          user_uuid: ctx.token.user_uuid,
        },
        request: {
          base_url: ctx.template!.base_url,
          messages: options.messages,
          provider: ctx.template!.provider,
          actual_model: ctx.template!.corresponding_model_name,
          client_model: options.model,
          other_params: ctx.requestBody,
          message_count: Array.isArray(options.messages) ? options.messages.length : 0,
          is_streaming: true,
        },
        response: {
          is_streaming: true,
          error_details: error.stack || error.message,
        },
      },
      billedTo: ctx.billingInfo.billedTo,
      billingMode: ctx.billingInfo.billingMode,
    }, request)
  }
}

/**
 * Normalize messages to Vercel AI SDK ModelMessage shape and drop empties.
 *
 * Always transforms — the AI SDK's UserContent schema only accepts
 * text | image | file, so OpenAI/legacy shapes (image_url, input_audio,
 * "audio") MUST be converted before reaching streamText. The transform
 * is idempotent: messages already in canonical shape pass through
 * untouched.
 */
const RECOGNIZED_PART_TYPES: ReadonlySet<string> = new Set([
  "text",
  "image",
  "image_url",
  "file",
  "audio",
  "input_audio",
  "reasoning",
  "tool-call",
  "tool-result",
  "tool-approval-request",
  "tool-approval-response",
])

const TOOL_RESULT_OUTPUT_TYPES: ReadonlySet<string> = new Set([
  "text",
  "json",
  "execution-denied",
  "error-text",
  "error-json",
  "content",
])

const VALID_MESSAGE_ROLES: ReadonlySet<string> = new Set([
  "system",
  "user",
  "assistant",
  "tool",
])

const ALLOWED_FINAL_PART_TYPES_BY_ROLE: Record<string, ReadonlySet<string>> = {
  system: new Set([]),
  user: new Set(["text", "image", "file"]),
  assistant: new Set([
    "text",
    "file",
    "reasoning",
    "tool-call",
    "tool-result",
    "tool-approval-request",
  ]),
  tool: new Set(["tool-result", "tool-approval-response"]),
}

export interface InvalidPartInfo {
  messageIndex: number
  partIndex: number
  reason: string
}

export interface FilterResult {
  validMessages: any[]
  transformationsApplied: number
  invalidParts: InvalidPartInfo[]
  invalidMessages: Array<{ messageIndex: number; reason: string }>
}

export function filterValidMessages(messages: any[]): FilterResult {
  let transformationsApplied = 0
  const invalidParts: InvalidPartInfo[] = []
  const invalidMessages: Array<{ messageIndex: number; reason: string }> = []
  const toolNamesByCallId = new Map<string, string>()

  const isJsonValue = (value: unknown): boolean => {
    if (value === null) return true
    if (["string", "number", "boolean"].includes(typeof value)) return true
    if (Array.isArray(value)) return value.every(isJsonValue)
    if (typeof value === "object") {
      return Object.values(value as Record<string, unknown>).every(isJsonValue)
    }
    return false
  }

  const parseToolInput = (input: unknown): unknown => {
    if (input === undefined || input === null || input === "") return {}
    if (typeof input !== "string") return input
    try {
      return JSON.parse(input)
    } catch {
      return input
    }
  }

  const buildToolOutput = (content: unknown): any => {
    if (
      content &&
      typeof content === "object" &&
      "type" in content &&
      TOOL_RESULT_OUTPUT_TYPES.has(String((content as { type?: unknown }).type))
    ) {
      return content
    }

    if (typeof content === "string") {
      const trimmed = content.trim()
      if (trimmed) {
        try {
          const parsed = JSON.parse(trimmed)
          if (isJsonValue(parsed)) {
            return { type: "json", value: parsed }
          }
        } catch {
          // Plain text tool output is valid.
        }
      }
      return { type: "text", value: content }
    }

    if (isJsonValue(content)) {
      return { type: "json", value: content }
    }

    return { type: "text", value: JSON.stringify(content) ?? String(content) }
  }

  const validateFinalContentParts = (
    role: string,
    content: any[],
    messageIndex: number,
  ) => {
    const allowedTypes = ALLOWED_FINAL_PART_TYPES_BY_ROLE[role]
    if (!allowedTypes) {
      return
    }

    content.forEach((part: any, partIndex: number) => {
      if (!part || typeof part !== "object" || typeof part.type !== "string") {
        return
      }
      if (!allowedTypes.has(part.type)) {
        invalidParts.push({
          messageIndex,
          partIndex,
          reason: `part type '${part.type}' is not valid for role '${role}' after normalization`,
        })
      }
    })
  }

  const normalizeToolCallPart = (
    toolCall: any,
    messageIndex: number,
    partIndex: number,
  ): any | null => {
    if (!toolCall || typeof toolCall !== "object") {
      invalidParts.push({
        messageIndex,
        partIndex,
        reason: `tool call is ${toolCall === null ? "null" : typeof toolCall}; expected an object`,
      })
      return null
    }

    const toolCallId = toolCall.toolCallId ?? toolCall.id
    const functionShape = toolCall.function && typeof toolCall.function === "object"
      ? toolCall.function
      : null
    const toolName = toolCall.toolName ?? functionShape?.name
    const input = toolCall.input ?? toolCall.args ?? functionShape?.arguments

    if (typeof toolCallId !== "string" || toolCallId.length === 0) {
      invalidParts.push({
        messageIndex,
        partIndex,
        reason: "tool call is missing a non-empty id/toolCallId",
      })
      return null
    }

    if (typeof toolName !== "string" || toolName.length === 0) {
      invalidParts.push({
        messageIndex,
        partIndex,
        reason: `tool call '${toolCallId}' is missing function.name/toolName`,
      })
      return null
    }

    toolNamesByCallId.set(toolCallId, toolName)
    return {
      type: "tool-call",
      toolCallId,
      toolName,
      input: parseToolInput(input),
      ...(typeof toolCall.providerExecuted === "boolean"
        ? { providerExecuted: toolCall.providerExecuted }
        : {}),
      ...(toolCall.providerOptions ? { providerOptions: toolCall.providerOptions } : {}),
    }
  }

  const normalizeToolResultPart = (
    part: any,
    msg: any,
    messageIndex: number,
    partIndex: number,
  ): any | null => {
    const toolCallId = part?.toolCallId ?? part?.tool_call_id ?? msg.toolCallId ?? msg.tool_call_id
    const toolName = part?.toolName ?? part?.tool_name ?? msg.toolName ?? msg.name ?? toolNamesByCallId.get(toolCallId)

    if (typeof toolCallId !== "string" || toolCallId.length === 0) {
      invalidParts.push({
        messageIndex,
        partIndex,
        reason: "tool result is missing a non-empty toolCallId/tool_call_id",
      })
      return null
    }

    if (typeof toolName !== "string" || toolName.length === 0) {
      invalidParts.push({
        messageIndex,
        partIndex,
        reason: `tool result '${toolCallId}' is missing toolName and no matching assistant tool call was found`,
      })
      return null
    }

    return {
      type: "tool-result",
      toolCallId,
      toolName,
      output: buildToolOutput(
        part && "output" in part
          ? part.output
          : part?.result ?? part?.content ?? msg.content
      ),
      ...(part?.providerOptions ? { providerOptions: part.providerOptions } : {}),
    }
  }

  const validMessages = messages
    .map((msg: any, messageIndex: number) => {
      if (!msg || typeof msg !== "object") {
        invalidMessages.push({
          messageIndex,
          reason: `message is ${msg === null ? "null" : typeof msg}; expected an object with role/content`,
        })
        return null
      }

      if (!VALID_MESSAGE_ROLES.has(msg.role)) {
        invalidMessages.push({
          messageIndex,
          reason: `role '${String(msg.role)}' is invalid; expected system, user, assistant, or tool`,
        })
        return null
      }

      const legacyToolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : []
      const normalizedLegacyToolCalls = legacyToolCalls
        .map((toolCall: any, partIndex: number) => normalizeToolCallPart(toolCall, messageIndex, partIndex))
        .filter((part: any) => part !== null)

      if (msg.role === "tool" && !Array.isArray(msg.content)) {
        if (msg.content === undefined || msg.content === null) {
          invalidMessages.push({
            messageIndex,
            reason: "tool message content is empty; expected a legacy tool result value or canonical tool-result parts",
          })
          return null
        }

        const toolResultPart = normalizeToolResultPart({}, msg, messageIndex, 0)
        if (!toolResultPart) return null
        transformationsApplied++
        return {
          ...msg,
          content: [toolResultPart],
        }
      }

      // Skip messages with empty/null/undefined content, except assistant
      // messages that only carry legacy tool_calls.
      if (msg.content === undefined || msg.content === null || msg.content === "") {
        if (normalizedLegacyToolCalls.length > 0) {
          transformationsApplied++
          validateFinalContentParts(msg.role, normalizedLegacyToolCalls, messageIndex)
          return {
            ...msg,
            content: normalizedLegacyToolCalls,
          }
        }
        return null
      }

      // If content is a string, keep as-is
      if (typeof msg.content === "string") {
        if (normalizedLegacyToolCalls.length > 0) {
          transformationsApplied++
          const finalContent = [
            ...(msg.content.trim().length > 0 ? [{ type: "text", text: msg.content }] : []),
            ...normalizedLegacyToolCalls,
          ]
          validateFinalContentParts(msg.role, finalContent, messageIndex)
          return {
            ...msg,
            content: finalContent,
          }
        }
        return msg.content.trim().length > 0 ? msg : null
      }

      if (Array.isArray(msg.content)) {
        let messageTransformed = normalizedLegacyToolCalls.length > 0
        const transformedContent = msg.content.map((part: any, partIndex: number) => {
          if (!part || typeof part !== "object") {
            invalidParts.push({
              messageIndex,
              partIndex,
              reason: `part is ${part === null ? "null" : typeof part}; expected an object with a 'type' field`,
            })
            return part
          }

          // Transform OpenAI image_url format to Vercel AI SDK image format
          // OpenAI: {type: "image_url", image_url: {url: "...", detail: "..."}}
          // Vercel: {type: "image", image: "...", detail: "..."}
          if (part.type === "image_url" && part.image_url?.url) {
            messageTransformed = true
            return {
              type: "image",
              image: part.image_url.url,
              ...(part.image_url.detail && { detail: part.image_url.detail })
            }
          }

          // Transform OpenAI input_audio format to Vercel AI SDK FilePart format
          // OpenAI: {type: "input_audio", input_audio: {data: "...", format: "wav"}}
          // Vercel AI SDK v5+ UserContent: {type: "file", data: "...", mediaType: "audio/wav"}
          if (part.type === "input_audio" && part.input_audio?.data) {
            messageTransformed = true
            const fmt = part.input_audio.format || "wav"
            return {
              type: "file",
              data: part.input_audio.data,
              mediaType: `audio/${fmt}`,
            }
          }

          // Legacy/intermediate audio shape: {type: "audio", audio|data: "...", mimeType|mediaType: "audio/wav"}
          // Older clients and a previous version of this transform produced this shape.
          // Vercel AI SDK has no "audio" user-content type — convert to FilePart.
          if (part.type === "audio") {
            const data = part.audio ?? part.data
            const mediaType = part.mediaType ?? part.mimeType ?? "audio/wav"
            if (data) {
              messageTransformed = true
              return {
                type: "file",
                data,
                mediaType,
              }
            }
          }

          if (part.type === "tool-call") {
            const normalized = normalizeToolCallPart(part, messageIndex, partIndex)
            return normalized ?? part
          }

          if (part.type === "tool-result") {
            const normalized = normalizeToolResultPart(part, msg, messageIndex, partIndex)
            return normalized ?? part
          }

          // Reject parts that are themselves shaped like Messages — the
          // `[{role:'user', content:[{role,content},...]}]` anti-pattern that
          // Vercel AI SDK's ModelMessage[] schema rejects after the fact.
          if (typeof part.type !== "string" || !RECOGNIZED_PART_TYPES.has(part.type)) {
            const lookedLikeMessage = "role" in part && "content" in part
            invalidParts.push({
              messageIndex,
              partIndex,
              reason: lookedLikeMessage
                ? `part is shaped like a Message (has 'role'/'content' but no recognized 'type'); a Message[] was likely wrapped inside a single message's content`
                : `part has no recognized 'type' (expected one of ${[...RECOGNIZED_PART_TYPES].join("|")}); got ${JSON.stringify(part).substring(0, 120)}`,
            })
            return part
          }

          return part
        })

        if (messageTransformed) {
          transformationsApplied++
        }

        const finalContent = [...transformedContent, ...normalizedLegacyToolCalls]
        validateFinalContentParts(msg.role, finalContent, messageIndex)

        return {
          ...msg,
          content: finalContent
        }
      }

      // Invalid: content is an object (not string or array)
      // This catches malformed formats like {images: [...]}
      console.warn("[AI] Invalid message content structure - must be string or array:", {
        role: msg.role,
        contentType: typeof msg.content,
        contentPreview: JSON.stringify(msg.content).substring(0, 200)
      })
      invalidMessages.push({
        messageIndex,
        reason: `content is ${typeof msg.content}; expected string or array of content parts`,
      })
      return null
    })
    .filter((msg: any) => msg !== null)

  return { validMessages, transformationsApplied, invalidParts, invalidMessages }
}

/**
 * Add CORS headers to streaming response
 */
export function addStreamCorsHeaders(response: Response): void {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
    "Access-Control-Allow-Credentials": "false",
  }

  Object.entries(corsHeaders).forEach(([key, value]) => {
    response.headers.set(key, value)
  })
}
