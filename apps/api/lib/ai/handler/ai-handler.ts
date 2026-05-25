/**
 * AI Endpoint Handler Wrapper
 *
 * Provides a unified wrapper for AI endpoints that handles:
 * - CORS preflight
 * - Authentication (with or without gameId)
 * - Wallet validation
 * - Model resolution
 * - Error handling
 *
 * Supports both game-scoped endpoints (/ai/[gameId]/...) and
 * direct API endpoints (/ai/v2/...) via the requireGameId config.
 */

import { NextRequest, NextResponse } from "next/server"
import { handleCorsOptions } from "@/lib/cors"
import { authenticateRequest, authenticateWithoutGame, type AuthSuccessResult } from "@/lib/ai/middleware/authenticate"
import { validateWallet, type WalletValidationSuccess } from "@/lib/ai/middleware/validate-wallet"
import { resolveModel, type ModelResolutionSuccess, type ModelType } from "@/lib/ai/middleware/resolve-model"
import { AIErrors, classifyError } from "@/lib/ai/response/error-response"
import { logImmediately } from "@/lib/log-utils"
import { captureApiError } from "@playkit/common/sentry"
import { getSDKInfo } from "@/lib/sdk-utils"
import type { PlatformModelTemplate, Token, Game } from "@playkit/db"

/**
 * Configuration for the AI handler
 */
export interface AIHandlerConfig {
  // Model type for this endpoint
  modelType: ModelType

  // Whether this endpoint requires a gameId in the route (default: true)
  // When false: uses token-only auth, game = null, no moderation
  requireGameId?: boolean

  // Whether to require input moderation
  requireModeration?: boolean

  // Whether to require wallet validation
  requireWallet?: boolean

  // Whether to skip model resolution (for list/query endpoints)
  skipModelResolution?: boolean

  // Failover configuration
  enableFailover?: boolean
  failoverConfig?: {
    maxAttempts?: number
    delayMs?: number
    enableGlobalLastResort?: boolean
  }
}

/**
 * Context provided to the handler function
 */
export interface AIHandlerContext {
  // Request metadata
  gameId: string
  startTime: number

  // Authentication data
  token: Token
  game: Game | null
  billingInfo: {
    billedTo: string
    billingMode: "player" | "developer"
  }

  // Wallet data (if requireWallet is true)
  walletUserId?: string
  effectiveBillingTo?: "player" | "developer"
  isDeveloperContext?: boolean

  // Model data (if skipModelResolution is false)
  template?: PlatformModelTemplate
  alternatives?: PlatformModelTemplate[]
  selectionReason?: "direct" | "weighted" | "failover" | "global_last_resort" | "circuit_bypassed"
  originalModel?: string

  // Parsed request body
  requestBody: any
}

/**
 * Handler function signature
 * Returns NextResponse or Response (streaming endpoints return plain Response)
 */
export type AIHandler = (
  ctx: AIHandlerContext,
  request: NextRequest
) => Promise<NextResponse | Response>

/**
 * Build Sentry extra from partial context
 */
function buildSentryExtra(ctx: Partial<AIHandlerContext>): Record<string, unknown> {
  return {
    gameId: ctx.gameId,
    userId: ctx.token?.user_uuid,
    tokenType: ctx.token?.token_type,
    billingMode: ctx.billingInfo?.billingMode,
    provider: ctx.template?.provider,
    requestedModel: ctx.originalModel,
    actualModel: ctx.template?.corresponding_model_name,
    selectionReason: ctx.selectionReason,
    responseTime: ctx.startTime ? Date.now() - ctx.startTime : undefined,
  }
}

/**
 * Create an AI endpoint handler with all middleware
 *
 * Supports two modes:
 * - requireGameId: true (default) — expects gameId in route params, full game context
 * - requireGameId: false — no gameId, token-only auth, game = null
 *
 * @param config - Handler configuration
 * @param handler - The actual endpoint handler function
 * @returns Next.js route handler (signature depends on requireGameId)
 *
 * @example
 * ```typescript
 * // Game-scoped endpoint
 * export const POST = createAIHandler(
 *   { modelType: 'chat', requireGameId: true },
 *   async (ctx, request) => { ... }
 * )
 *
 * // Direct API endpoint (no gameId)
 * export const POST = createAIHandler(
 *   { modelType: 'chat', requireGameId: false },
 *   async (ctx, request) => { ... }
 * )
 * ```
 */
export function createAIHandler(
  config: AIHandlerConfig,
  handler: AIHandler
): any {
  const requireGameId = config.requireGameId !== false

  if (requireGameId) {
    // Game-scoped handler: expects params with gameId
    return async (
      request: NextRequest,
      { params }: { params: Promise<{ gameId: string }> }
    ): Promise<NextResponse | Response> => {
      const startTime = Date.now()
      const { gameId } = await params

      const ctx: Partial<AIHandlerContext> = {
        gameId,
        startTime,
      }

      try {
        // 1. Authenticate request with game
        const authResult = await authenticateRequest(request, gameId)
        if (!authResult.success) {
          return authResult.response
        }

        ctx.token = authResult.token
        ctx.game = authResult.game
        ctx.billingInfo = authResult.billingInfo
        ctx.requestBody = null

        // 2. Parse request body
        try {
          ctx.requestBody = await request.json()
        } catch (error) {
          if (error instanceof SyntaxError) {
            return AIErrors.invalidRequestBody(error.message)
          }
          throw error
        }

        // 3 & 4. Validate wallet and resolve model in parallel
        const shouldValidateWallet = config.requireWallet !== false
        const shouldResolveModel = !config.skipModelResolution && ctx.requestBody?.model

        if (shouldValidateWallet || shouldResolveModel) {
          const [walletResult, modelResult] = await Promise.all([
            shouldValidateWallet
              ? validateWallet(authResult.game, authResult.token)
              : null,
            shouldResolveModel
              ? resolveModel(
                  ctx.requestBody.model,
                  gameId,
                  authResult.token.user_uuid,
                  config.modelType,
                  [],
                  // Forward-compat: clients MAY include a `variant` field; no-op today.
                  typeof ctx.requestBody?.variant === "string"
                    ? ctx.requestBody.variant
                    : undefined,
                )
              : null,
          ])

          if (walletResult && !walletResult.success) {
            return walletResult.response
          }
          if (modelResult && !modelResult.success) {
            return modelResult.response
          }

          if (walletResult?.success) {
            ctx.walletUserId = walletResult.walletUserId
            ctx.effectiveBillingTo = walletResult.effectiveBillingTo
            ctx.isDeveloperContext = walletResult.isDeveloperContext
          }
          if (modelResult?.success) {
            ctx.template = modelResult.template
            ctx.alternatives = modelResult.alternatives
            ctx.selectionReason = modelResult.selectionReason
            ctx.originalModel = modelResult.originalModel
          }
        }

        // 5. Call the handler
        return await handler(ctx as AIHandlerContext, request)
      } catch (error) {
        return handleError(error, config, ctx, startTime, gameId, request)
      }
    }
  } else {
    // Direct API handler: no gameId in route
    return async (
      request: NextRequest
    ): Promise<NextResponse | Response> => {
      const startTime = Date.now()
      const gameId = "direct-api"

      const ctx: Partial<AIHandlerContext> = {
        gameId,
        startTime,
      }

      try {
        // 1. Authenticate (token-only, no game)
        const authResult = await authenticateWithoutGame(request)
        if (!authResult.success) {
          return authResult.response
        }

        ctx.token = authResult.token
        ctx.game = null
        ctx.billingInfo = authResult.billingInfo
        ctx.requestBody = null

        // 2. Parse request body
        try {
          ctx.requestBody = await request.json()
        } catch (error) {
          if (error instanceof SyntaxError) {
            return AIErrors.invalidRequestBody(error.message)
          }
          throw error
        }

        // 3 & 4. Validate wallet and resolve model in parallel — game=null for Direct API
        const shouldValidateWallet = config.requireWallet !== false
        const shouldResolveModel = !config.skipModelResolution && ctx.requestBody?.model

        if (shouldValidateWallet || shouldResolveModel) {
          const [walletResult, modelResult] = await Promise.all([
            shouldValidateWallet
              ? validateWallet(null, authResult.token)
              : null,
            shouldResolveModel
              ? resolveModel(
                  ctx.requestBody.model,
                  null,
                  authResult.token.user_uuid,
                  config.modelType,
                  [],
                  // Forward-compat: clients MAY include a `variant` field; no-op today.
                  typeof ctx.requestBody?.variant === "string"
                    ? ctx.requestBody.variant
                    : undefined,
                )
              : null,
          ])

          if (walletResult && !walletResult.success) {
            return walletResult.response
          }
          if (modelResult && !modelResult.success) {
            return modelResult.response
          }

          if (walletResult?.success) {
            ctx.walletUserId = walletResult.walletUserId
            ctx.effectiveBillingTo = walletResult.effectiveBillingTo
            ctx.isDeveloperContext = walletResult.isDeveloperContext
          }
          if (modelResult?.success) {
            ctx.template = modelResult.template
            ctx.alternatives = modelResult.alternatives
            ctx.selectionReason = modelResult.selectionReason
            ctx.originalModel = modelResult.originalModel
          }
        }

        // 5. Call the handler
        return await handler(ctx as AIHandlerContext, request)
      } catch (error) {
        return handleError(error, config, ctx, startTime, gameId, request)
      }
    }
  }
}

/**
 * Shared error handling for both handler modes
 */
async function handleError(
  error: unknown,
  config: AIHandlerConfig,
  ctx: Partial<AIHandlerContext>,
  startTime: number,
  gameId: string,
  request: NextRequest,
): Promise<NextResponse> {
  console.error(`[AI-HANDLER] Request failed:`, error)
  await captureApiError(error, `/ai/${config.modelType}`, "POST", buildSentryExtra(ctx), getSDKInfo(request))

  const traceId = await logImmediately({
    userId: ctx.token?.user_uuid || "unknown",
    gameId,
    action: "ai_error",
    details: {
      error: {
        message: error instanceof Error ? error.message : String(error),
        responseTime: Date.now() - startTime,
      },
    },
  }, request)

  if (error instanceof Error) {
    const { isTimeout } = classifyError(error)
    if (isTimeout) {
      return AIErrors.timeout(traceId || undefined)
    }
    return AIErrors.internal(traceId || undefined)
  }

  return AIErrors.internal(traceId || undefined)
}

/**
 * Create an OPTIONS handler for CORS preflight
 */
export function createOptionsHandler(): (request: NextRequest) => Promise<NextResponse> {
  return async (request: NextRequest) => {
    return handleCorsOptions(request, true)
  }
}

/**
 * Helper to create both POST and OPTIONS handlers
 */
export function createAIEndpoint(
  config: AIHandlerConfig,
  handler: AIHandler
): {
  POST: any
  OPTIONS: (request: NextRequest) => Promise<NextResponse>
} {
  return {
    POST: createAIHandler(config, handler),
    OPTIONS: createOptionsHandler(),
  }
}
