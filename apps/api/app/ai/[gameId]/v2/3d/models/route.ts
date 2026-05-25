/**
 * 3D 生成端点 - 获取可用模型列表
 * GET /ai/[gameId]/v2/3d/models
 */

import { type NextRequest } from "next/server"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { getTokenById, getGame, getActiveTemplates } from "@playkit/db"
import { generateUUID } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { isValidUUID, looksLikeDeveloperToken } from "@/lib/utils/uuid-validator"
import { captureApiError } from "@playkit/common/sentry"
import { getSDKInfo } from "@/lib/sdk-utils"


// CORS 预检请求
export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

// 获取可用的 3D 模型列表
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const { gameId } = await params
  const traceId = generateUUID()

  try {
    // 1. 验证 gameId 格式
    if (!isValidUUID(gameId)) {
      const errorCode = looksLikeDeveloperToken(gameId)
        ? ERROR_CODES.INVALID_GAME_ID_DEV_TOKEN
        : ERROR_CODES.INVALID_GAME_ID
      return createCorsResponse(
        {
          error: {
            code: errorCode,
            message: getErrorMessage(errorCode),
            traceId,
          },
        },
        { status: 400 },
        request
      )
    }

    // 2. 验证认证头
    const authHeader = request.headers.get("Authorization")
    if (!authHeader?.startsWith("Bearer ")) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.AUTH_MISSING_HEADER,
            message: getErrorMessage(ERROR_CODES.AUTH_MISSING_HEADER),
            traceId,
          },
        },
        { status: 401 },
        request
      )
    }

    const tokenId = authHeader.slice(7)

    // 3. 验证 Token
    const tokenResult = await getTokenById(tokenId)
    if (!tokenResult) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.AUTH_INVALID_TOKEN,
            message: getErrorMessage(ERROR_CODES.AUTH_INVALID_TOKEN),
            traceId,
          },
        },
        { status: 401 },
        request
      )
    }

    // 4. 验证 Token 与 Game 匹配
    if (tokenResult.game_id && tokenResult.game_id !== gameId) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH,
            message: getErrorMessage(ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH),
            traceId,
          },
        },
        { status: 403 },
        request
      )
    }

    // 5. 获取 Game
    const game = await getGame(gameId)
    if (!game) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.GAME_NOT_FOUND,
            message: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND),
            traceId,
          },
        },
        { status: 404 },
        request
      )
    }

    // 6. Stage 5: 3D model list comes from routing-table (catalog projected).
    const templates = await getActiveTemplates('3d')

    // 7. 按 model_name 去重（同一模型多个 provider 只显示一次，价格取最高值）
    type ThreeDTemplate = {
      model_name: string
      model_description: string | null
      icon: string | null
      usd_cost_per_call: number
      billing_enabled: boolean
      billing_mode: string | null
      is_recommended: boolean
      series: string | null
    }
    const modelMap = new Map<string, ThreeDTemplate>()
    for (const t of templates) {
      const row: ThreeDTemplate = {
        model_name: t.model_name,
        model_description: t.model_description ?? null,
        icon: t.icon ?? null,
        usd_cost_per_call: Number(t.usd_cost_per_call ?? 0),
        billing_enabled: Boolean(t.billing_enabled),
        billing_mode: t.billing_mode ?? null,
        is_recommended: Boolean(t.is_recommended),
        series: t.series ?? null,
      }
      const existing = modelMap.get(row.model_name)
      if (!existing) {
        modelMap.set(row.model_name, row)
      } else {
        if (row.usd_cost_per_call > existing.usd_cost_per_call) {
          existing.usd_cost_per_call = row.usd_cost_per_call
        }
        if (row.is_recommended) existing.is_recommended = true
      }
    }

    // 8. 格式化返回数据 (sorted by recommended DESC, model_name ASC for stability)
    const models = Array.from(modelMap.values())
      .sort((a, b) => {
        if (a.is_recommended !== b.is_recommended) return a.is_recommended ? -1 : 1
        return a.model_name.localeCompare(b.model_name)
      })
      .map((t) => ({
        id: t.model_name,
        name: t.model_name,
        description: t.model_description,
        icon: t.icon,
        pricing: {
          usd_per_call: t.usd_cost_per_call,
          billing_mode: t.billing_mode || 'call',
          billing_enabled: t.billing_enabled,
        },
        is_recommended: t.is_recommended,
        series: t.series,
      }))

    return createCorsResponse(
      {
        models,
        count: models.length,
      },
      { status: 200 },
      request
    )
  } catch (error) {
    console.error("[3D] Error fetching models:", error)
    await captureApiError(error, "/ai/v2/3d/models", "GET", { gameId }, getSDKInfo(request))

    return createCorsResponse(
      {
        error: {
          code: ERROR_CODES.INTERNAL_ERROR,
          message: getErrorMessage(ERROR_CODES.INTERNAL_ERROR),
          traceId,
        },
      },
      { status: 500 },
      request
    )
  }
}
