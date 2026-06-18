/**
 * AI Endpoint Error Response Factory
 *
 * Provides unified error response creation for all AI endpoints.
 * Ensures consistent error format and HTTP status codes.
 */

import { NextResponse } from "next/server"
import { ERROR_CODES, getErrorMessage, type ErrorCode } from "@playkit/common/errors"
import { createCorsResponse } from "@/lib/cors"
import { generateUUID } from "@playkit/db"

/**
 * Error code to HTTP status code mapping
 */
const ERROR_STATUS_MAP: Partial<Record<ErrorCode, number>> = {
  // 400 Bad Request
  [ERROR_CODES.INVALID_GAME_ID]: 400,
  [ERROR_CODES.INVALID_GAME_ID_DEV_TOKEN]: 400,
  [ERROR_CODES.MISSING_PARAMS]: 400,
  [ERROR_CODES.MISSING_PARAMETERS]: 400,
  [ERROR_CODES.INVALID_REQUEST]: 400,
  [ERROR_CODES.INVALID_REQUEST_BODY]: 400,
  [ERROR_CODES.INVALID_MESSAGES_SHAPE]: 400,
  [ERROR_CODES.EMPTY_MESSAGES]: 400,
  [ERROR_CODES.INCOMPATIBLE_PARAMETERS]: 400,
  [ERROR_CODES.VALIDATION_ERROR]: 400,
  [ERROR_CODES.INVALID_ENDPOINT]: 400,
  [ERROR_CODES.INVALID_SIZE_FORMAT]: 400,
  [ERROR_CODES.INVALID_SIZE_VALUE]: 400,
  [ERROR_CODES.SIZE_EXCEEDS_LIMIT]: 400,
  [ERROR_CODES.SIZE_NOT_MULTIPLE]: 400,
  [ERROR_CODES.SIZE_NOT_ALLOWED]: 400,
  [ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED]: 400,
  [ERROR_CODES.TOO_MANY_INPUT_IMAGES]: 400,
  [ERROR_CODES.INVALID_VOICE_ID]: 400,
  [ERROR_CODES.SUBTITLE_NOT_SUPPORTED]: 400,
  [ERROR_CODES.INVALID_OUTPUT_FORMAT]: 400,
  [ERROR_CODES.VOICE_MIX_CONFLICT]: 400,
  [ERROR_CODES.INVALID_VOICE_MIX]: 400,
  [ERROR_CODES.INVALID_AUDIO_TAG]: 400,
  [ERROR_CODES.INTERJECTIONS_NOT_SUPPORTED]: 400,
  [ERROR_CODES.MODERATION_FLAGGED]: 400,
  [ERROR_CODES.OUTPUT_MODERATION_FLAGGED]: 400,
  [ERROR_CODES.PROMPT_TOO_LONG]: 400,
  [ERROR_CODES.NEGATIVE_PROMPT_TOO_LONG]: 400,
  [ERROR_CODES.PROMPT_REQUIRED]: 400,

  // 401 Unauthorized
  [ERROR_CODES.AUTH_MISSING_HEADER]: 401,
  [ERROR_CODES.AUTH_INVALID_TOKEN]: 401,
  [ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH]: 401,
  [ERROR_CODES.INVALID_TOKEN]: 401,
  [ERROR_CODES.TOKEN_EXPIRED]: 401,
  [ERROR_CODES.UNAUTHORIZED]: 401,

  // 402 Payment Required
  [ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT]: 402,
  [ERROR_CODES.INSUFFICIENT_CREDITS]: 402,
  [ERROR_CODES.PROVIDER_PAYMENT_REQUIRED]: 402,
  [ERROR_CODES.TOKEN_SPENDING_LIMIT_REACHED]: 402,

  // 403 Forbidden
  [ERROR_CODES.PLAYER_AI_ACCESS_BLOCKED]: 403,
  [ERROR_CODES.GAME_SUSPENDED]: 403,
  [ERROR_CODES.GAME_ACCESS_DENIED]: 403,
  [ERROR_CODES.ACCESS_DENIED]: 403,
  [ERROR_CODES.PERMISSION_DENIED]: 403,

  // 404 Not Found
  [ERROR_CODES.GAME_NOT_FOUND]: 404,
  [ERROR_CODES.MODEL_NOT_FOUND]: 404,
  [ERROR_CODES.ENDPOINT_NOT_FOUND]: 404,
  [ERROR_CODES.USER_NOT_FOUND]: 404,
  [ERROR_CODES.TASK_NOT_FOUND]: 404,

  // 429 Too Many Requests
  [ERROR_CODES.PROVIDER_RATE_LIMIT]: 429,
  [ERROR_CODES.GATEWAY_RATE_LIMITED]: 429,
  [ERROR_CODES.TASK_POLL_TOO_FAST]: 429,

  // 503 Service Unavailable
  [ERROR_CODES.MODEL_NOT_AVAILABLE]: 503,
  [ERROR_CODES.PROVIDER_UNAVAILABLE]: 503,
  [ERROR_CODES.ENDPOINT_SUSPENDED]: 503,
  [ERROR_CODES.MODERATION_SERVICE_UNAVAILABLE]: 503,

  // 504 Gateway Timeout
  [ERROR_CODES.TIMEOUT_REACHED]: 504,

  // 500 Internal Server Error (default)
  [ERROR_CODES.INTERNAL_ERROR]: 500,
  [ERROR_CODES.DATABASE_ERROR]: 500,
  [ERROR_CODES.NETWORK_ERROR]: 500,
  [ERROR_CODES.PROVIDER_ERROR]: 500,
  [ERROR_CODES.CONFIGURATION_ERROR]: 500,
}

export interface AIErrorOptions {
  status?: number
  traceId?: string
  details?: any
  moderation?: {
    input?: { flagged: boolean; category_scores: any }
    output?: { flagged: boolean; category_scores: any }
  }
}

/**
 * Create a standardized AI error response with CORS headers
 */
export function createAIErrorResponse(
  code: string,
  options: AIErrorOptions = {}
): NextResponse {
  const status = options.status || ERROR_STATUS_MAP[code as ErrorCode] || 500
  const traceId = options.traceId || generateUUID()
  const message = getErrorMessage(code as ErrorCode)

  const body: any = {
    error: {
      code,
      message,
      traceId,
    },
  }

  if (options.details) {
    body.error.details = options.details
  }

  if (options.moderation) {
    body.moderation = options.moderation
  }

  return createCorsResponse(body, { status }, undefined, true)
}

/**
 * Pre-defined error factories for common AI endpoint errors
 */
export const AIErrors = {
  // Game ID validation
  invalidGameId: (gameId?: string) =>
    createAIErrorResponse(ERROR_CODES.INVALID_GAME_ID),

  invalidGameIdDevToken: () =>
    createAIErrorResponse(ERROR_CODES.INVALID_GAME_ID_DEV_TOKEN),

  // Authentication
  authMissing: () =>
    createAIErrorResponse(ERROR_CODES.AUTH_MISSING_HEADER),

  authInvalid: () =>
    createAIErrorResponse(ERROR_CODES.AUTH_INVALID_TOKEN),

  authTokenGameMismatch: () =>
    createAIErrorResponse(ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH),

  // Game
  gameNotFound: (traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.GAME_NOT_FOUND, { traceId }),

  gameSuspended: () =>
    createAIErrorResponse(ERROR_CODES.GAME_SUSPENDED, { traceId: "GAME_SUSPENDED" }),

  playerAiAccessBlocked: () =>
    createAIErrorResponse(ERROR_CODES.PLAYER_AI_ACCESS_BLOCKED),

  // Model
  modelNotFound: (model: string, traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.MODEL_NOT_FOUND, {
      traceId,
      details: { model },
    }),

  modelNotAvailable: (traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.MODEL_NOT_AVAILABLE, { traceId }),

  invalidModelType: (expectedType: string, actualType: string, traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.INVALID_ENDPOINT, {
      traceId,
      details: { expectedType, actualType },
    }),

  // Parameters
  missingParams: (message: string, traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.MISSING_PARAMS, {
      traceId,
      details: { message },
    }),

  incompatibleParams: (message: string, traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.INCOMPATIBLE_PARAMETERS, {
      traceId,
      details: { message },
    }),

  invalidRequestBody: (syntaxError?: string) =>
    createAIErrorResponse(ERROR_CODES.INVALID_REQUEST_BODY, {
      details: syntaxError ? { syntaxError } : undefined,
    }),

  invalidMessagesShape: (detail: string, traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.INVALID_MESSAGES_SHAPE, {
      traceId,
      details: { message: detail },
    }),

  emptyMessages: (traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.EMPTY_MESSAGES, { traceId }),

  // Billing / Wallet
  insufficientBalance: (mode: "player" | "developer", traceId?: string) => {
    const code = mode === "developer"
      ? "INSUFFICIENT_DEVELOPER_BALANCE"
      : ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT
    const message = mode === "developer"
      ? "Developer wallet has insufficient balance"
      : getErrorMessage(ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT)

    return createCorsResponse(
      { error: { code, message, traceId: traceId || generateUUID() } },
      { status: 402 },
      undefined,
      true
    )
  },

  walletNotFound: (mode: "player" | "developer", traceId?: string) => {
    const code = mode === "developer"
      ? "DEVELOPER_WALLET_NOT_FOUND"
      : ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT
    const message = mode === "developer"
      ? "Developer wallet not found"
      : getErrorMessage(ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT)

    return createCorsResponse(
      { error: { code, message, traceId: traceId || generateUUID() } },
      { status: 402 },
      undefined,
      true
    )
  },

  tokenSpendingLimitReached: (walletHasBalance: boolean, traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.TOKEN_SPENDING_LIMIT_REACHED, {
      status: 402,
      traceId,
      details: {
        walletHasBalance,
        suggestedRechargeAmounts: [1.0, 5.0, 10.0],
      },
    }),

  walletSuspended: (mode: "player" | "developer", traceId?: string) => {
    const code = mode === "developer"
      ? "DEVELOPER_WALLET_SUSPENDED"
      : "PLAYER_WALLET_SUSPENDED"
    const message = mode === "developer"
      ? "Developer wallet is suspended"
      : "Player wallet is suspended"

    return createCorsResponse(
      { error: { code, message, traceId: traceId || generateUUID() } },
      { status: 403 },
      undefined,
      true
    )
  },

  // Moderation
  moderationFlagged: (moderation?: AIErrorOptions["moderation"], traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.MODERATION_FLAGGED, { traceId, moderation }),

  outputModerationFlagged: (moderation?: AIErrorOptions["moderation"], traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.OUTPUT_MODERATION_FLAGGED, { traceId, moderation }),

  // Image size
  invalidImageSize: (error: { code: string; message: string }, traceId?: string) =>
    createAIErrorResponse(error.code, { traceId, details: error }),

  // Speech / TTS voice validation
  invalidVoiceId: (voiceId: string, traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.INVALID_VOICE_ID, {
      traceId,
      details: { voiceId },
    }),

  // Speech / TTS — generic 400 for the request-validation codes
  // (INVALID_OUTPUT_FORMAT / VOICE_MIX_CONFLICT / INVALID_VOICE_MIX /
  // INVALID_AUDIO_TAG / INTERJECTIONS_NOT_SUPPORTED). Message is passed via
  // details so the caller sees the specific reason.
  ttsBadRequest: (
    code: string,
    detail?: unknown,
    traceId?: string,
  ) => createAIErrorResponse(code, { traceId, details: detail }),

  // Speech / TTS subtitle capability
  subtitleNotSupported: (
    detail: { requested?: string; supported?: string[] } | undefined,
    traceId?: string,
  ) =>
    createAIErrorResponse(ERROR_CODES.SUBTITLE_NOT_SUPPORTED, {
      traceId,
      details: detail,
    }),

  // Image input capability
  imageInputNotSupported: (traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED, { traceId }),

  tooManyInputImages: (maxAllowed: number, provided: number, traceId?: string) =>
    createCorsResponse(
      {
        error: {
          code: ERROR_CODES.TOO_MANY_INPUT_IMAGES,
          message: `Too many input images. This model supports up to ${maxAllowed} image(s).提供的输入图像过多，此模型最多支持 ${maxAllowed} 张图像。`,
          traceId: traceId || generateUUID(),
          details: { maxAllowed, provided },
        },
      },
      { status: 400 },
      undefined,
      true
    ),

  // Audio input capability
  audioInputNotSupported: (traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.AUDIO_INPUT_NOT_SUPPORTED, { traceId }),

  tooManyInputAudios: (maxAllowed: number, provided: number, traceId?: string) =>
    createCorsResponse(
      {
        error: {
          code: ERROR_CODES.TOO_MANY_INPUT_AUDIOS,
          message: `Too many input audios. This model supports up to ${maxAllowed} audio(s).提供的输入音频过多，此模型最多支持 ${maxAllowed} 个音频。`,
          traceId: traceId || generateUUID(),
          details: { maxAllowed, provided },
        },
      },
      { status: 400 },
      undefined,
      true
    ),

  // Provider errors
  providerError: (traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.PROVIDER_ERROR, { traceId }),

  providerRateLimit: (traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.PROVIDER_RATE_LIMIT, { traceId }),

  // Timeout
  timeout: (traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.TIMEOUT_REACHED, { traceId }),

  // Internal
  internal: (traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.INTERNAL_ERROR, { traceId }),

  // Failover
  allProvidersFailed: (traceId?: string) =>
    createCorsResponse(
      {
        error: {
          code: "ALL_PROVIDERS_FAILED",
          message: "All model providers failed to respond. Please try again later.",
          traceId: traceId || generateUUID(),
        },
      },
      { status: 503 },
      undefined,
      true
    ),

  // BYOK exclusive: the studio's key is required for this model but is unusable,
  // and fallback to the shared service is disabled by the studio.
  byokKeyUnavailable: (traceId?: string) =>
    createCorsResponse(
      {
        error: {
          code: "BYOK_KEY_UNAVAILABLE",
          message:
            "Your provider key is required for this model but is currently unavailable, and fallback to the shared service is disabled. Check the key in your dashboard.",
          traceId: traceId || generateUUID(),
        },
      },
      { status: 502 },
      undefined,
      true
    ),

  // Structured output
  objectGenerationFailed: (message: string, traceId?: string) =>
    createCorsResponse(
      {
        error: {
          code: "OBJECT_GENERATION_FAILED",
          message: "Failed to generate valid structured data according to the provided schema",
          details: message,
          traceId: traceId || generateUUID(),
        },
      },
      { status: 422 },
      undefined,
      true
    ),

  // Tool calling errors
  toolNotFound: (message: string, traceId?: string) =>
    createCorsResponse(
      {
        error: {
          code: "TOOL_NOT_FOUND",
          message: "The model attempted to call a tool that doesn't exist in the provided tools list",
          details: message,
          traceId: traceId || generateUUID(),
        },
      },
      { status: 400 },
      undefined,
      true
    ),

  invalidToolInput: (message: string, traceId?: string) =>
    createCorsResponse(
      {
        error: {
          code: "INVALID_TOOL_INPUT",
          message: "The model provided invalid parameters for a tool call",
          details: message,
          traceId: traceId || generateUUID(),
        },
      },
      { status: 400 },
      undefined,
      true
    ),

  // 3D generation
  taskNotFound: (traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.TASK_NOT_FOUND, { traceId }),

  taskPollTooFast: (traceId?: string) =>
    createAIErrorResponse(ERROR_CODES.TASK_POLL_TOO_FAST, { traceId }),
}

/**
 * Determine error code based on error type
 */
export function classifyError(error: Error): {
  code: string
  isTimeout: boolean
  isProviderError: boolean
} {
  const isTimeout =
    error.name === "TimeoutError" ||
    error.message.includes("timeout") ||
    error.message.includes("aborted due to timeout") ||
    error.message.includes("operation was aborted")

  const isProviderError =
    error.message.includes("API key") ||
    error.message.includes("authentication") ||
    error.message.includes("rate limit") ||
    error.message.includes("quota") ||
    error.message.includes("model") ||
    error.message.includes("provider") ||
    error.message.includes("API") ||
    error.message.includes("request failed") ||
    error.name === "AISDKError" ||
    !!(error as any).cause ||
    /40[0-9]|50[0-9]/.test(error.message)

  let code: string = ERROR_CODES.INTERNAL_ERROR
  if (isTimeout) {
    code = ERROR_CODES.TIMEOUT_REACHED
  } else if (isProviderError) {
    code = ERROR_CODES.PROVIDER_ERROR
  }

  return { code, isTimeout, isProviderError }
}
