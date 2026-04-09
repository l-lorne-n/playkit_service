/**
 * 3D 生成端点 - 获取可用模型列表
 * GET /ai/[gameId]/v2/3d/models
 */

import { type NextRequest } from "next/server"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { getTokenById, getGame } from "@playkit/db"
import { generateUUID } from "@playkit/db"
import { db } from "@playkit/db"
import { platform_model_templates } from "@playkit/db/schema"
import { sql, eq, and, desc, asc } from "@playkit/db/orm"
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

    // 6. 查询所有活跃的 3D 模型模板（使用 USD 价格字段）
    const templates = await db
      .select({
        model_name: platform_model_templates.model_name,
        model_description: platform_model_templates.model_description,
        icon: platform_model_templates.icon,
        usd_cost_per_call: platform_model_templates.usd_cost_per_call,
        billing_enabled: platform_model_templates.billing_enabled,
        billing_mode: platform_model_templates.billing_mode,
        is_recommended: platform_model_templates.is_recommended,
        series: platform_model_templates.series,
      })
      .from(platform_model_templates)
      .where(
        and(
          eq(platform_model_templates.model_type, '3d'),
          eq(platform_model_templates.is_active, true)
        )
      )
      .orderBy(
        desc(platform_model_templates.is_recommended),
        asc(platform_model_templates.model_name)
      )

    // 7. 按 model_name 去重（同一模型多个 provider 只显示一次，价格取最高值）
    const modelMap = new Map<string, (typeof templates)[number]>()
    for (const t of templates) {
      const existing = modelMap.get(t.model_name)
      if (!existing) {
        modelMap.set(t.model_name, { ...t })
      } else {
        if (Number(t.usd_cost_per_call) > Number(existing.usd_cost_per_call))
          existing.usd_cost_per_call = t.usd_cost_per_call
        if (t.is_recommended) existing.is_recommended = t.is_recommended
      }
    }

    // 8. 格式化返回数据
    const models = Array.from(modelMap.values()).map((t: any) => ({
      id: t.model_name,
      name: t.model_name,
      description: t.model_description,
      icon: t.icon,
      pricing: {
        usd_per_call: Number(t.usd_cost_per_call) || 0,
        billing_mode: t.billing_mode || 'call',
        billing_enabled: t.billing_enabled,
      },
      is_recommended: t.is_recommended || false,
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
