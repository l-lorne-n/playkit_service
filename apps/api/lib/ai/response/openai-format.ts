/**
 * OpenAI Response Format Utilities
 *
 * Converts AI SDK responses to OpenAI-compatible API format.
 * Used by:
 * - New /ai/v2/ endpoints (default format)
 * - Existing /ai/[gameId]/v2/ endpoints (when raw: true)
 */

import { NextResponse } from "next/server"
import { JsonToSseTransformStream } from "ai"
import { createCorsResponse } from "@/lib/cors"
import { ERROR_CODES, getErrorMessage, type ErrorCode } from "@playkit/common/errors"
import { wrapStreamWithTimeout } from "@/lib/ai/streaming/stream-timeout"

// ============================================================
// A) OpenAI SSE Streaming Response
// ============================================================

/**
 * Convert AI SDK streamText result to OpenAI-compatible SSE streaming response.
 *
 * Uses streamResult.fullStream to get all event types, maps each to
 * OpenAI chat.completion.chunk format, then pipes through JsonToSseTransformStream
 * which handles `data: {json}\n\n` encoding and `data: [DONE]\n\n` termination.
 */
export function createOpenAIStreamingResponse(
  streamResult: { fullStream: AsyncIterable<any> },
  modelName: string,
  requestId: string,
  options?: { startTime?: number },
): Response {
  const created = Math.floor(Date.now() / 1000)
  const completionId = `chatcmpl-${requestId}`

  // Track tool call index for incremental tool call streaming
  let toolCallIndex = 0

  const transformStream = new TransformStream<any, any>({
    async start(controller) {
      // Send initial chunk with role
      controller.enqueue({
        id: completionId,
        object: "chat.completion.chunk",
        created,
        model: modelName,
        choices: [{
          index: 0,
          delta: { role: "assistant", content: "" },
          finish_reason: null,
        }],
      })
    },

    async transform(event, controller) {
      switch (event.type) {
        case "text-delta": {
          controller.enqueue({
            id: completionId,
            object: "chat.completion.chunk",
            created,
            model: modelName,
            choices: [{
              index: 0,
              delta: { content: event.textDelta },
              finish_reason: null,
            }],
          })
          break
        }

        case "tool-call": {
          // Complete tool call (non-streaming tool calls)
          controller.enqueue({
            id: completionId,
            object: "chat.completion.chunk",
            created,
            model: modelName,
            choices: [{
              index: 0,
              delta: {
                tool_calls: [{
                  index: toolCallIndex,
                  id: event.toolCallId,
                  type: "function",
                  function: {
                    name: event.toolName,
                    arguments: JSON.stringify(event.args),
                  },
                }],
              },
              finish_reason: null,
            }],
          })
          toolCallIndex++
          break
        }

        case "tool-call-streaming-start": {
          // Start of a streaming tool call
          controller.enqueue({
            id: completionId,
            object: "chat.completion.chunk",
            created,
            model: modelName,
            choices: [{
              index: 0,
              delta: {
                tool_calls: [{
                  index: toolCallIndex,
                  id: event.toolCallId,
                  type: "function",
                  function: {
                    name: event.toolName,
                    arguments: "",
                  },
                }],
              },
              finish_reason: null,
            }],
          })
          break
        }

        case "tool-call-delta": {
          // Incremental tool call arguments
          controller.enqueue({
            id: completionId,
            object: "chat.completion.chunk",
            created,
            model: modelName,
            choices: [{
              index: 0,
              delta: {
                tool_calls: [{
                  index: toolCallIndex,
                  function: {
                    arguments: event.argsTextDelta,
                  },
                }],
              },
              finish_reason: null,
            }],
          })
          break
        }

        case "finish": {
          // Final chunk with finish_reason and usage
          const chunk: any = {
            id: completionId,
            object: "chat.completion.chunk",
            created,
            model: modelName,
            choices: [{
              index: 0,
              delta: {},
              finish_reason: mapFinishReason(event.finishReason),
            }],
          }

          if (event.usage) {
            chunk.usage = {
              prompt_tokens: event.usage.inputTokens || 0,
              completion_tokens: event.usage.outputTokens || 0,
              total_tokens: event.usage.totalTokens || 0,
            }
          }

          controller.enqueue(chunk)
          break
        }

        case "reasoning-delta": {
          // OpenAI/DeepSeek-compatible reasoning passthrough. v6 reasoning parts
          // carry the chunk text on `.delta`.
          controller.enqueue({
            id: completionId,
            object: "chat.completion.chunk",
            created,
            model: modelName,
            choices: [{
              index: 0,
              delta: { reasoning_content: event.delta },
              finish_reason: null,
            }],
          })
          break
        }

        // Note: step-finish is intentionally not handled here.
        // Tool call index tracking is done by the tool-call handler (non-streaming)
        // and tool-call-streaming-start handler (streaming).

        // Ignore other event types (source, file, start-step, etc.)
        default:
          break
      }
    },
  })

  // Pipe: fullStream → transformStream → JsonToSseTransformStream → Response
  const asyncIterableToStream = (iterable: AsyncIterable<any>): ReadableStream => {
    const iterator = iterable[Symbol.asyncIterator]()
    return new ReadableStream({
      async pull(controller) {
        try {
          const { value, done } = await iterator.next()
          if (done) {
            controller.close()
          } else {
            controller.enqueue(value)
          }
        } catch (error) {
          controller.error(error)
        }
      },
    })
  }

  // Conditionally wrap with timeout if startTime is provided
  const stream = options?.startTime
    ? wrapStreamWithTimeout(streamResult.fullStream, options.startTime)
    : streamResult.fullStream

  const readable = asyncIterableToStream(stream)
    .pipeThrough(transformStream)
    .pipeThrough(new JsonToSseTransformStream())

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
      "Access-Control-Allow-Credentials": "false",
    },
  })
}

// ============================================================
// B) OpenAI Non-Streaming JSON Response
// ============================================================

/**
 * Format a generateText result as OpenAI chat.completion JSON.
 * Strips PlayKit-specific fields (moderation, etc.).
 */
export function formatOpenAIResponse(
  result: {
    text?: string
    reasoningText?: string
    toolCalls?: any[]
    output?: any
    usage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number }
    response?: { id?: string; timestamp?: Date }
    finishReason?: string
  },
  modelName: string,
  options?: { isStructuredOutput?: boolean; cost?: { input_usd: number; output_usd: number; total_usd: number } },
): object {
  const id = result.response?.id || `chatcmpl-${Date.now()}`
  const created = Math.floor((result.response?.timestamp?.getTime() || Date.now()) / 1000)

  const message: any = {
    role: "assistant",
    content: options?.isStructuredOutput
      ? JSON.stringify(result.output)
      : (result.text || ""),
  }

  // OpenAI/DeepSeek-compatible reasoning passthrough (only when present).
  if (result.reasoningText) {
    message.reasoning_content = result.reasoningText
  }

  // Add tool calls if present
  if (result.toolCalls && result.toolCalls.length > 0) {
    message.tool_calls = result.toolCalls.map((tc: any) => ({
      id: tc.toolCallId,
      type: "function",
      function: {
        name: tc.toolName,
        arguments: JSON.stringify(tc.args),
      },
    }))
  }

  return {
    id,
    object: "chat.completion",
    created,
    model: modelName,
    choices: [{
      index: 0,
      message,
      finish_reason: mapFinishReason(result.finishReason),
    }],
    usage: {
      prompt_tokens: result.usage?.inputTokens || 0,
      completion_tokens: result.usage?.outputTokens || 0,
      total_tokens: result.usage?.totalTokens || 0,
    },
    ...(options?.cost ? { cost: options.cost } : {}),
  }
}

// ============================================================
// C) OpenAI Error Format
// ============================================================

/**
 * PlayKit error code → OpenAI error type mapping
 */
const ERROR_TYPE_MAP: Record<string, string> = {
  // Authentication errors
  [ERROR_CODES.AUTH_MISSING_HEADER]: "authentication_error",
  [ERROR_CODES.AUTH_INVALID_TOKEN]: "authentication_error",
  [ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH]: "authentication_error",
  [ERROR_CODES.INVALID_TOKEN]: "authentication_error",
  [ERROR_CODES.TOKEN_EXPIRED]: "authentication_error",
  [ERROR_CODES.UNAUTHORIZED]: "authentication_error",

  // Rate limit errors
  [ERROR_CODES.PROVIDER_RATE_LIMIT]: "rate_limit_error",
  [ERROR_CODES.GATEWAY_RATE_LIMITED]: "rate_limit_error",

  // Insufficient quota
  [ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT]: "insufficient_quota",
  [ERROR_CODES.INSUFFICIENT_CREDITS]: "insufficient_quota",
  [ERROR_CODES.PROVIDER_PAYMENT_REQUIRED]: "insufficient_quota",
}

function getOpenAIErrorType(code: string): string {
  if (ERROR_TYPE_MAP[code]) return ERROR_TYPE_MAP[code]
  if (code.startsWith("AUTH_")) return "authentication_error"
  if (code.includes("INSUFFICIENT") || code.includes("BALANCE")) return "insufficient_quota"
  if (code.includes("RATE_LIMIT")) return "rate_limit_error"

  // Check by HTTP status range
  const status = getStatusForCode(code)
  if (status >= 500) return "server_error"

  return "invalid_request_error"
}

function getStatusForCode(code: string): number {
  // Import the status map logic from error-response.ts
  const ERROR_STATUS_MAP: Partial<Record<string, number>> = {
    [ERROR_CODES.INVALID_GAME_ID]: 400,
    [ERROR_CODES.MISSING_PARAMS]: 400,
    [ERROR_CODES.INVALID_REQUEST]: 400,
    [ERROR_CODES.INVALID_REQUEST_BODY]: 400,
    [ERROR_CODES.INCOMPATIBLE_PARAMETERS]: 400,
    [ERROR_CODES.AUTH_MISSING_HEADER]: 401,
    [ERROR_CODES.AUTH_INVALID_TOKEN]: 401,
    [ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH]: 401,
    [ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT]: 402,
    [ERROR_CODES.INSUFFICIENT_CREDITS]: 402,
    [ERROR_CODES.GAME_SUSPENDED]: 403,
    [ERROR_CODES.GAME_NOT_FOUND]: 404,
    [ERROR_CODES.MODEL_NOT_FOUND]: 404,
    [ERROR_CODES.PROVIDER_RATE_LIMIT]: 429,
    [ERROR_CODES.MODEL_NOT_AVAILABLE]: 503,
    [ERROR_CODES.TIMEOUT_REACHED]: 504,
    [ERROR_CODES.INTERNAL_ERROR]: 500,
  }
  return ERROR_STATUS_MAP[code] || 500
}

/**
 * Create an OpenAI-format error response with CORS headers.
 */
export function createOpenAIError(
  code: string,
  message: string,
  status?: number,
): NextResponse {
  const httpStatus = status || getStatusForCode(code)

  return createCorsResponse(
    {
      error: {
        message,
        type: getOpenAIErrorType(code),
        param: null,
        code,
      },
    },
    { status: httpStatus },
    undefined,
    true,
  )
}

/**
 * Convert an existing PlayKit NextResponse error to OpenAI format.
 * Reads the response body, extracts code/message, re-formats.
 *
 * If raw is false, returns the original response unchanged.
 */
export async function maybeRawError(
  playkitResponse: NextResponse,
  raw: boolean,
): Promise<NextResponse> {
  if (!raw) return playkitResponse

  try {
    const body = await playkitResponse.clone().json()
    const error = body?.error
    if (!error) return playkitResponse

    const code = error.code || "unknown_error"
    const message = error.details?.message || error.message || getErrorMessage(code as ErrorCode) || "An error occurred"

    return createOpenAIError(code, message, playkitResponse.status)
  } catch {
    // If we can't parse the response, return as-is
    return playkitResponse
  }
}

// ============================================================
// D) OpenAI Image Response Format
// ============================================================

/**
 * Format image generation result as OpenAI images response.
 * Matches the official OpenAI image generation response schema.
 *
 * Strips PlayKit-specific fields (moderation, size_fixed, transparent_success, b64_json_original).
 */
export function formatOpenAIImageResponse(
  images: Array<{ b64_json: string; [key: string]: any }>,
  options?: {
    background?: string    // "transparent" | "opaque" | "auto"
    outputFormat?: string  // "png" | "jpeg" | "webp"
    size?: string          // "1024x1024" | "1536x1024" | "1024x1536" | "auto"
    quality?: string       // "auto" | "high" | "medium" | "low"
    usage?: {
      inputTokens?: number
      outputTokens?: number
      totalTokens?: number
    }
  },
): object {
  const result: any = {
    created: Math.floor(Date.now() / 1000),
    data: images.map(img => ({ b64_json: img.b64_json })),
  }

  // Echo back request parameters (matches OpenAI response schema)
  if (options?.background) result.background = options.background
  if (options?.outputFormat) result.output_format = options.outputFormat
  if (options?.size) result.size = options.size
  if (options?.quality) result.quality = options.quality

  // Token usage (GPT image models return token-based billing)
  if (options?.usage) {
    result.usage = {
      total_tokens: options.usage.totalTokens || 0,
      input_tokens: options.usage.inputTokens || 0,
      output_tokens: options.usage.outputTokens || 0,
    }
  }

  return result
}

// ============================================================
// Helpers
// ============================================================

/**
 * Map AI SDK finish reasons to OpenAI finish reasons
 */
function mapFinishReason(reason?: string): string {
  switch (reason) {
    case "stop": return "stop"
    case "length": return "length"
    case "content-filter": return "content_filter"
    case "tool-calls": return "tool_calls"
    case "error": return "stop"
    case "other": return "stop"
    default: return "stop"
  }
}
