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
import { mapBudgetToReasoningEffort } from "@/lib/ai/types"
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
 * Build thinking/reasoning provider options
 */
export function buildThinkingProviderOptions(
  thinking: { enabled?: boolean; budgetTokens?: number } | undefined,
  provider: string
): any {
  if (!thinking?.enabled || !thinking?.budgetTokens) {
    return undefined
  }

  const lowerProvider = provider.toLowerCase()
  const budgetTokens = thinking.budgetTokens

  if (lowerProvider === "anthropic" || lowerProvider === "compatible") {
    return {
      anthropic: {
        thinking: {
          type: "enabled",
          budgetTokens: Math.max(1024, budgetTokens),
        },
      },
    }
  }

  if (lowerProvider === "openai") {
    return {
      openai: {
        reasoningEffort: mapBudgetToReasoningEffort(budgetTokens),
      },
    }
  }

  if (lowerProvider === "google") {
    return {
      google: {
        thinkingConfig: {
          thinkingBudget: budgetTokens,
        },
      },
    }
  }

  return undefined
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
          type: ctx.token.token_type,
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
          type: ctx.token.token_type,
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
 * Transform and filter messages to ensure compatibility with Vercel AI SDK.
 *
 * When autoFix is enabled (default):
 * - Transforms OpenAI format {type: "image_url", image_url: {url: "..."}} to Vercel AI SDK format {type: "image", image: "..."}
 * - Filters out empty/null/undefined content
 * - Validates content structure
 *
 * @param messages - Array of messages to process
 * @param autoFix - When true, auto-transform OpenAI format to Vercel AI SDK format (default: true)
 * @returns Object with validMessages array and transformationsApplied count
 */
export function filterValidMessages(messages: any[], autoFix: boolean = true): { validMessages: any[], transformationsApplied: number } {
  let transformationsApplied = 0

  const validMessages = messages
    .map((msg: any) => {
      // Skip messages with empty/null/undefined content
      if (msg.content === undefined || msg.content === null || msg.content === "") {
        return null
      }

      // If content is a string, keep as-is
      if (typeof msg.content === "string") {
        return msg.content.trim().length > 0 ? msg : null
      }

      // If content is an array, optionally transform OpenAI format to Vercel AI SDK format
      if (Array.isArray(msg.content)) {
        if (autoFix) {
          let messageTransformed = false
          const transformedContent = msg.content.map((part: any) => {
            if (!part || typeof part !== "object") return part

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

            return part
          })

          if (messageTransformed) {
            transformationsApplied++
          }

          return {
            ...msg,
            content: transformedContent
          }
        }

        // Without autoFix, just validate that content has at least one valid part
        const hasValidPart = msg.content.some((part: any) => {
          if (!part || typeof part !== "object") return false
          if (part.type === "text" && part.text) return true
          if (part.type === "image" && part.image) return true
          if (part.type === "image_url" && part.image_url) return true
          if (part.type === "file" && part.data) return true
          if (part.type === "audio" && (part.audio || part.data)) return true
          if (part.type === "input_audio" && part.input_audio?.data) return true
          return false
        })

        return hasValidPart ? msg : null
      }

      // Invalid: content is an object (not string or array)
      // This catches malformed formats like {images: [...]}
      console.warn("[AI] Invalid message content structure - must be string or array:", {
        role: msg.role,
        contentType: typeof msg.content,
        contentPreview: JSON.stringify(msg.content).substring(0, 200)
      })
      return null
    })
    .filter((msg: any) => msg !== null)

  return { validMessages, transformationsApplied }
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
