import { type NextRequest } from 'next/server'
import { handleCorsOptions, createCorsResponse } from '@/lib/cors'
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { generateUUID } from "@playkit/db"
import { isValidUUID, looksLikeDeveloperToken } from '@/lib/utils/uuid-validator'
import { getTokenById, updateTokenLastUsed, getGame } from "@playkit/db"
import { moderateText } from '@/lib/moderation'
import { captureApiError } from "@playkit/common/sentry"
import { getSDKInfo } from "@/lib/sdk-utils"

/**
 * POST /ai/[gameId]/v1/moderations/text
 *
 * Content moderation endpoint for text input.
 *
 * Request body:
 * {
 *   "input": "text to moderate"
 * }
 *
 * Response:
 * {
 *   "id": "uuid",
 *   "results": [{
 *     "flagged": boolean,
 *     "categories": { illicit, sexual, hate, violence },
 *     "category_scores": { illicit, sexual, hate, violence }
 *   }]
 * }
 *
 * TODO: Future implementation tasks:
 * - [ ] Add billing/usage tracking for moderation calls
 * - [ ] Add rate limiting
 * - [ ] Add logging to database
 * - [ ] Support external API access
 * - [ ] Add image moderation support
 */

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true)
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const { gameId } = await params

  // Validate gameId format
  if (!isValidUUID(gameId)) {
    const errorCode = looksLikeDeveloperToken(gameId)
      ? ERROR_CODES.INVALID_GAME_ID_DEV_TOKEN
      : ERROR_CODES.INVALID_GAME_ID

    return createCorsResponse(
      {
        error: {
          code: errorCode,
          message: getErrorMessage(errorCode),
          traceId: generateUUID(),
        },
      },
      { status: 400 },
      undefined,
      true
    )
  }

  try {
    // Verify authentication
    const authHeader = request.headers.get('authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.AUTH_MISSING_HEADER,
            message: getErrorMessage(ERROR_CODES.AUTH_MISSING_HEADER),
            traceId: generateUUID(),
          },
        },
        { status: 401 },
        undefined,
        true
      )
    }

    const token = authHeader.replace('Bearer ', '')
    const tokenResult = await getTokenById(token)

    if (!tokenResult) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.AUTH_INVALID_TOKEN,
            message: getErrorMessage(ERROR_CODES.AUTH_INVALID_TOKEN),
            traceId: generateUUID(),
          },
        },
        { status: 401 },
        undefined,
        true
      )
    }

    // Verify token matches game
    if (tokenResult.game_id && tokenResult.game_id !== gameId) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH,
            message: getErrorMessage(ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH),
            traceId: generateUUID(),
          },
        },
        { status: 403 },
        undefined,
        true
      )
    }

    // Verify game exists and is not suspended
    const game = await getGame(gameId)
    if (!game) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.GAME_NOT_FOUND,
            message: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND),
            traceId: generateUUID(),
          },
        },
        { status: 404 },
        undefined,
        true
      )
    }

    if (game.is_suspended) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.GAME_SUSPENDED,
            message: getErrorMessage(ERROR_CODES.GAME_SUSPENDED),
            traceId: generateUUID(),
          },
        },
        { status: 403 },
        undefined,
        true
      )
    }

    // Parse request body
    const body = await request.json()
    const { input } = body

    if (!input || typeof input !== 'string') {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MISSING_PARAMETERS,
            message: 'Missing or invalid "input" parameter. Expected a string.',
            traceId: generateUUID(),
          },
        },
        { status: 400 },
        undefined,
        true
      )
    }

    // Update token last used
    await updateTokenLastUsed(token)

    // TODO: Add billing/usage tracking
    // TODO: Add rate limiting check
    // TODO: Add logging

    // Perform moderation
    const result = await moderateText(input)

    return createCorsResponse(result, { status: 200 }, undefined, true)
  } catch (error) {
    console.error('[Moderation] Error:', error)
    await captureApiError(error, "/ai/v1/moderations/text", "POST", { gameId }, getSDKInfo(request))

    return createCorsResponse(
      {
        error: {
          code: ERROR_CODES.INTERNAL_ERROR,
          message: getErrorMessage(ERROR_CODES.INTERNAL_ERROR),
          traceId: generateUUID(),
        },
      },
      { status: 500 },
      undefined,
      true
    )
  }
}
