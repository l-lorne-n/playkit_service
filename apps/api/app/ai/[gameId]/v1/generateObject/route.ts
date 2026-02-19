/**
 * @deprecated This endpoint is deprecated and will be removed in a future version.
 *
 * **Migration Guide:**
 * Please migrate to the `/chat` endpoint which now supports structured output generation.
 *
 * **Before (generateObject):**
 * ```typescript
 * POST /ai/{gameId}/v1/generateObject
 * {
 *   "model": "gpt-4",
 *   "prompt": "Generate a recipe",
 *   "schema": { "type": "object", "properties": {...} },
 *   "output": "object"
 * }
 * ```
 *
 * **After (chat with schema):**
 * ```typescript
 * POST /ai/{gameId}/v1/chat
 * {
 *   "model": "gpt-4",
 *   "messages": [{ "role": "user", "content": "Generate a recipe" }],
 *   "schema": { "type": "object", "properties": {...} },
 *   "output": "object",
 *   "stream": true  // Now supports streaming!
 * }
 * ```
 *
 * **Benefits of migrating:**
 * - Streaming support for structured outputs
 * - Tool calling support (cannot be used with schema)
 * - Unified API surface
 * - Better maintained and tested
 *
 * **Timeline:**
 * This endpoint will continue to work but may be removed in version 2.0
 */

import { NextRequest, NextResponse } from "next/server"
import { generateObject } from "ai"
import { jsonSchema } from "ai"
import { createChatModel, isErrorResponse } from "@/lib/ai"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { captureApiError } from "@playkit/common/sentry"
import { getSDKInfo } from "@/lib/sdk-utils"

import {
  getTokenById,
  updateTokenLastUsed,
  getGame,
  isGameDeveloper,
} from "@playkit/db"
import { logAfterResponse, logImmediately } from "@/lib/log-utils"
import { recordModelUsage } from "@playkit/db"
import { resolveModelWithProviderSelection } from "@playkit/db"
import { generateUUID } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { calculateCost, chargeByBillingMode } from "@/lib/billing-utils"
import { getWallet } from "@playkit/db"
import { MINIMUM_BALANCE_USD } from "@/lib/constants/billing"
import { isValidUUID, looksLikeDeveloperToken } from "@/lib/utils/uuid-validator"
import { createTimeoutController } from "@/lib/utils/timeout-controller"

interface GenerateObjectRequest {
  model: string
  prompt?: string
  messages?: Array<{
    role: 'system' | 'user' | 'assistant' | 'tool'
    content: string | Array<any>
  }>
  schema: object  // JSON Schema
  output?: 'object' | 'array' | 'enum' | 'no-schema'
  schemaName?: string
  schemaDescription?: string
  enum?: string[]
  temperature?: number
  maxTokens?: number
  system?: string
}

// 计算成本的辅助函数 - 已废弃，使用 billing-utils
// function calculateCost(
//   promptTokens: number,
//   completionTokens: number,
//   inputCostPerMtok: number,
//   outputCostPerMtok: number,
// ): number {
//   const inputCost = (promptTokens / 1000000) * inputCostPerMtok
//   const outputCost = (completionTokens / 1000000) * outputCostPerMtok
//   return inputCost + outputCost
// }

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true)
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const startTime = Date.now()
  const { gameId } = await params

  // 验证 gameId 格式
  if (!isValidUUID(gameId)) {
    const errorCode = looksLikeDeveloperToken(gameId)
      ? ERROR_CODES.INVALID_GAME_ID_DEV_TOKEN
      : ERROR_CODES.INVALID_GAME_ID

    console.error("[AI GenerateObject] Invalid game ID:", gameId)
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

  let tokenResult: any = null
  let template: any = null
  let requestBody: any = null

  try {
    // 获取Authorization header
    const authHeader = request.headers.get("authorization")
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      console.error("[AI GenerateObject] Error:", ERROR_CODES.AUTH_MISSING_HEADER, getErrorMessage(ERROR_CODES.AUTH_MISSING_HEADER))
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

    const token = authHeader.substring(7)

    // 验证token
    tokenResult = await getTokenById(token)
    if (!tokenResult) {
      console.error("[AI GenerateObject] Error:", ERROR_CODES.AUTH_INVALID_TOKEN, getErrorMessage(ERROR_CODES.AUTH_INVALID_TOKEN))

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

    // 验证游戏存在
    const game = await getGame(gameId)
    if (!game) {
      console.error("[AI GenerateObject] Error:", ERROR_CODES.GAME_NOT_FOUND, getErrorMessage(ERROR_CODES.GAME_NOT_FOUND))
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.GAME_NOT_FOUND, message: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND) } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.GAME_NOT_FOUND,
            message: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND),
            traceId: errorLogId,
          },
        },
        { status: 404 },
      undefined,
      true
      )
    }

    // 解析请求体
    requestBody = await request.json()
    const { model, prompt, messages, schema, output = 'object', schemaName, schemaDescription, enum: enumValues, temperature, maxTokens, system } = requestBody

    if (!model) {
      console.error("[AI GenerateObject] Error:", ERROR_CODES.MISSING_PARAMS, "Model is required")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Model is required" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MISSING_PARAMS,
            message: "Model is required",
            traceId: errorLogId,
          },
        },
        { status: 400 },
      undefined,
      true
      )
    }

    // prompt 或 messages 至少需要一个
    if (!prompt && (!messages || messages.length === 0)) {
      console.error("[AI GenerateObject] Error:", ERROR_CODES.MISSING_PARAMS, "Either prompt or messages is required")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Either prompt or messages is required" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MISSING_PARAMS,
            message: "Either prompt or messages is required",
            traceId: errorLogId,
          },
        },
        { status: 400 },
      undefined,
      true
      )
    }

    if (!schema && output !== 'enum' && output !== 'no-schema') {
      console.error("[AI GenerateObject] Error:", ERROR_CODES.MISSING_PARAMS, "Schema is required for object and array output types")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Schema is required for object and array output types" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MISSING_PARAMS,
            message: "Schema is required for object and array output types",
            traceId: errorLogId,
          },
        },
        { status: 400 },
      undefined,
      true
      )
    }

    // 使用多 Provider 支持的模型解析
    const originalModel = model
    const providerSelection = await resolveModelWithProviderSelection(model)

    if (!providerSelection) {
      console.error("[AI GenerateObject] Error:", ERROR_CODES.MODEL_NOT_FOUND, `Model '${model}' not found or not active`)
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MODEL_NOT_FOUND, message: `Model '${model}' not found or not active` } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MODEL_NOT_FOUND,
            message: `Model '${model}' not found or not active`,
            traceId: errorLogId,
          },
        },
        { status: 404 },
      undefined,
      true
      )
    }

    const { group, selectionReason, alternatives } = providerSelection
    template = providerSelection.template

    // 记录 Provider 选择日志
    if (group) {
      console.log(`[MULTI-PROVIDER] Selected ${template.provider} (weight=${template.weight}) for model ${model} | Reason: ${selectionReason} | Alternatives: ${alternatives.length}`)
    } else if (template.model_name !== originalModel) {
      console.log(`[MODEL-REROUTE] ${originalModel} -> ${template.model_name} | Game: ${gameId}`)
    }

    // 验证模板是否激活
    if (!template.is_active) {
      console.error("[AI GenerateObject] Error:", ERROR_CODES.MODEL_NOT_AVAILABLE, "Model is not currently active")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MODEL_NOT_AVAILABLE, message: "Model is not currently active" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MODEL_NOT_AVAILABLE,
            message: "Model is not currently active",
            traceId: errorLogId,
          },
        },
        { status: 503 },
      undefined,
      true
      )
    }

    // 验证Token访问权限
    if (tokenResult.game_id !== null && tokenResult.game_id !== gameId) {
      console.error("[AI GenerateObject] Error:", ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH, getErrorMessage(ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH))
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH, message: getErrorMessage(ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH) } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH,
            message: getErrorMessage(ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH),
            traceId: errorLogId,
          },
        },
        { status: 401 },
      undefined,
      true
      )
    }

    // 检查游戏是否被暂停
if (game.is_suspended) {
  console.error("[AI XXX] Error:", ERROR_CODES.GAME_SUSPENDED, getErrorMessage(ERROR_CODES.GAME_SUSPENDED))
  // 不再记录日志，只生成一个 traceId 方便前端追踪
  const traceId = generateUUID()
  return createCorsResponse(
    {
      error: {
        code: ERROR_CODES.GAME_SUSPENDED,
        message: getErrorMessage(ERROR_CODES.GAME_SUSPENDED),
        traceId : "GAME_SUSPENDED",
      },
    },
    { status: 403 },
      undefined,
      true
  )
}

    // 根据 billing_mode 检查钱包余额
    const effectiveBillingMode = (game.billing_mode || 'player') as 'player' | 'developer'
    const walletUserId = effectiveBillingMode === 'developer' ? game.user_id : tokenResult.user_uuid

    console.log(`[AI GenerateObject] Checking wallet balance for billing_mode=${effectiveBillingMode}, userId=${walletUserId}`)

    const wallet = await getWallet(walletUserId)
    if (!wallet) {
      const errorCode = effectiveBillingMode === 'developer'
        ? "DEVELOPER_WALLET_NOT_FOUND"
        : ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT
      const errorMessage = effectiveBillingMode === 'developer'
        ? "开发者钱包不存在"
        : getErrorMessage(ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT)

      console.error(`[AI GenerateObject] Error: ${errorCode}`)
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: errorCode, message: errorMessage } },
      })
      return createCorsResponse(
        {
          error: {
            code: errorCode,
            message: errorMessage,
            traceId: errorLogId,
          },
        },
        { status: 402 },
        undefined,
        true
      )
    }

    if (!wallet.is_active) {
      const errorCode = effectiveBillingMode === 'developer'
        ? "DEVELOPER_WALLET_SUSPENDED"
        : "PLAYER_WALLET_SUSPENDED"
      const errorMessage = effectiveBillingMode === 'developer'
        ? "开发者钱包已暂停"
        : "玩家钱包已暂停"

      console.error(`[AI GenerateObject] Error: ${errorCode}`)
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: errorCode, message: errorMessage } },
      })
      return createCorsResponse(
        {
          error: {
            code: errorCode,
            message: errorMessage,
            traceId: errorLogId,
          },
        },
        { status: 403 },
        undefined,
        true
      )
    }

    // 检查余额是否足够
    const currentBalance = wallet.balance_usd
    if (currentBalance <= MINIMUM_BALANCE_USD) {
      const errorCode = effectiveBillingMode === 'developer'
        ? "INSUFFICIENT_DEVELOPER_BALANCE"
        : ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT
      const errorMessage = effectiveBillingMode === 'developer'
        ? "开发者钱包余额不足"
        : getErrorMessage(ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT)

      console.error(`[AI GenerateObject] Error: ${errorCode}, balance: ${currentBalance}`)
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: {
          error: {
            code: errorCode,
            message: errorMessage,
            currentBalance
          }
        },
      })
      return createCorsResponse(
        {
          error: {
            code: errorCode,
            message: errorMessage,
            traceId: errorLogId,
          },
        },
        { status: 402 },
        undefined,
        true
      )
    }

    // 更新token最后使用时间
    await updateTokenLastUsed(token)

    // 解密API密钥（getActiveTemplateByModel已经解密）
    const decryptedApiKey = template.api_key

    // 创建AI SDK模型实例
    const modelResult = createChatModel(template, decryptedApiKey)

    // 检查是否返回了错误响应
    if (isErrorResponse(modelResult)) {
      return modelResult as Response
    }
    const configuredModel = modelResult

    // 创建超时控制器
    const timeout = createTimeoutController(startTime, "generateObject")

    // 准备generateObject参数
    const generateParams: any = {
      model: configuredModel,
      abortSignal: timeout.signal,
    }

    // 添加 prompt 或 messages
    if (messages && messages.length > 0) {
      generateParams.messages = messages
    } else if (prompt) {
      generateParams.prompt = prompt
    }

    // 添加可选参数
    if (temperature !== undefined) generateParams.temperature = temperature
    if (maxTokens !== undefined) generateParams.maxTokens = maxTokens
    if (system) generateParams.system = system

    // 处理不同的输出类型
    if (output === 'enum') {
      if (!enumValues || enumValues.length === 0) {
        console.error("[AI GenerateObject] Error:", ERROR_CODES.MISSING_PARAMS, "Enum values are required for enum output")
        const errorLogId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Enum values are required for enum output" } },
        })
        return createCorsResponse(
          {
            error: {
              code: ERROR_CODES.MISSING_PARAMS,
              message: "Enum values are required for enum output",
              traceId: errorLogId,
            },
          },
          { status: 400 },
      undefined,
      true
        )
      }
      generateParams.output = 'enum'
      generateParams.enum = enumValues
    } else if (output === 'no-schema') {
      generateParams.output = 'no-schema'
    } else {
      // object or array output
      generateParams.output = output
      generateParams.schema = jsonSchema(schema)
      if (schemaName) generateParams.schemaName = schemaName
      if (schemaDescription) generateParams.schemaDescription = schemaDescription
    }

    switch (template.provider) {

      case 'gitee':
        console.log(schema);
        generateParams.system = generateParams.system +"请根据以下JSON Schema生成结构化对象。且不包含```json和```" || "请根据以下JSON Schema生成结构化对象。且不包含```json和``"
        generateParams.system += `\n\nJSON Schema:\n${JSON.stringify(generateParams.schema, null, 2)}`
            // console.log(JSON.stringify(generateParams.providerOptions.gitee.guided_json, null, 2))

        break
    }

    console.log("generating..")
    // 生成结构化对象
    const result = await generateObject(generateParams)
    timeout.cleanup()

    // 使用简化的计费函数计算费用
    const promptTokens = result.usage?.inputTokens || 0
    const completionTokens = result.usage?.outputTokens || 0
    const totalTokens = result.usage?.totalTokens || promptTokens + completionTokens

    const billingResult = calculateCost({
      template: template,
      promptTokens,
      completionTokens,
      callCount: 1,
      discountRate: game.discount_rate || 1.0,
    })

    const { totalCostUsd, snapshots } = billingResult

    try {
      // 1. 记录模型使用情况
      const usageRecord = await recordModelUsage({
        templateId: template.id,
        userId: tokenResult.user_uuid,
        gameId: game.id,
        modelName: model,
        provider: template.provider,
        promptTokens,
        completionTokens,
        totalTokens,
        totalCostUsd,
        inputCostSnapshot: snapshots.inputCostUsdPerMtokSnapshot,
        outputCostSnapshot: snapshots.outputCostUsdPerMtokSnapshot,
        usdCostPerCallSnapshot: snapshots.usdCostPerCallSnapshot,
        discountRateSnapshot: snapshots.discountRateSnapshot,
        // Multi-provider tracking
        requestedModelName: originalModel,
        actualTemplateId: template.id,
        selectionReason: selectionReason || "direct",
      })

      // 2. 根据 billing_mode 扣款
      if (totalCostUsd > 0) {
        const billingMode = (game.billing_mode || 'player') as 'player' | 'developer'

        console.log(`[AI GenerateObject] Charging via billing_mode: ${billingMode}`)

        const chargeResult = await chargeByBillingMode(
          billingMode,
          tokenResult.user_uuid,     // 玩家 ID
          game.owner_id || game.user_id, // 游戏所有者 (组织或个人开发者，兼容旧数据)
          totalCostUsd,
          {
            gameId: game.id,
            modelUsageId: usageRecord.id,
            modelName: model,
            provider: template.provider,
            promptTokens,
            completionTokens,
            totalTokens,
          },
          game.channel_type    // 渠道类型：standalone 使用 unified_wallet，其他使用 channel_wallet
        )

        if (chargeResult.success) {
          console.log(`[AI GenerateObject] Charged $${totalCostUsd.toFixed(6)} from ${chargeResult.chargedUserId}, new balance: $${chargeResult.newBalance.toFixed(6)}`)
        } else {
          console.warn("[AI GenerateObject] Failed to charge wallet:", chargeResult.error)
        }
      }

      console.log("[AI GenerateObject] Usage recorded and charged successfully")
    } catch (error) {
      console.error("[AI GenerateObject] Failed to record usage or charge:", error)
      await captureApiError(error, "/ai/v1/generateObject", "POST", { operation: "record_usage_charge" })
    }

    const responseTime = Date.now() - startTime

    // 记录用户操作日志（异步，不阻塞）
    logAfterResponse({
      userId: tokenResult.user_uuid,
      gameId,
      action: "ai_generate_object",
      details: {
        error: null,
        token: {
          id: tokenResult.id,
          type: tokenResult.token_type,
          user_uuid: tokenResult.user_uuid,
        },
        request: {
          base_url: template.base_url,
          prompt,
          schema: schemaName || "unnamed",
          output_type: output,
          provider: template.provider,
          actual_model: template.corresponding_model_name,
          client_model: model,
          other_params: requestBody,
        },
        response: {
          id: result.response?.id || `gen_obj_${Date.now()}`,
          model: model,
          usage: {
            prompt_tokens: result.usage?.inputTokens || 0,
            completion_tokens: result.usage?.outputTokens || 0,
            total_tokens: result.usage?.totalTokens || 0
          },
          status: 200,
          finish_reason: result.finishReason,
          response_time: responseTime,
        },
      },
    }, request)


    // 记录使用已废弃端点的警告
    console.warn("[AI GenerateObject] DEPRECATION WARNING: /generateObject endpoint is deprecated. Please migrate to /chat endpoint with schema parameter.")

    // 返回结构化响应（带有 deprecation headers）
    return createCorsResponse({
      object: result.object,
      finishReason: result.finishReason,
      usage: {
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        totalTokens: result.usage.totalTokens,
        cost: totalCostUsd
      },
      model,
      id: result.response?.id || `gen_obj_${Date.now()}`,
      timestamp: new Date().toISOString()
    }, {
      headers: {
        'X-Deprecated': 'true',
        'X-Deprecation-Info': 'This endpoint is deprecated. Use /chat with schema parameter instead.',
        'X-Deprecation-Migration-Guide': 'https://docs.agentland.io/migration/generateobject-to-chat',
        'X-Deprecation-Version': '2.0',
      }
    }, undefined, true)

  } catch (error: unknown) {
    console.error("[AI GenerateObject] Request failed:", error)
    await captureApiError(error, "/ai/v1/generateObject", "POST", { gameId }, getSDKInfo(request))

    const responseTime = Date.now() - startTime
    let errorLogId = generateUUID()

    // 检测 JSON 解析错误
    if (error instanceof SyntaxError) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.INVALID_REQUEST_BODY,
            message: getErrorMessage(ERROR_CODES.INVALID_REQUEST_BODY),
            details: {
              syntaxError: error.message
            },
            traceId: errorLogId,
          },
        },
        { status: 400 },
        undefined,
        true
      )
    }

    // 记录用户操作错误日志
    if (tokenResult?.user_uuid) {
      try {
        const logId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_generate_object_error",
          details: {
            error: {
              message: error instanceof Error ? error.message : String(error),
              response_time: responseTime,
            },
            token: {
              id: tokenResult.id,
              type: tokenResult.token_type,
              user_uuid: tokenResult.user_uuid,
            },
            request: {
              base_url: template?.base_url || "unknown",
              prompt: requestBody?.prompt || null,
              schema: requestBody?.schemaName || "unknown",
              provider: template?.provider || "unknown",
              actual_model: template?.corresponding_model_name || "unknown",
              client_model: requestBody?.model || "unknown",
              other_params: requestBody || null,
            },
            response: {
              error_details: error instanceof Error ? error.stack || error.message : String(error)
            },
          },
        })
        if (logId) errorLogId = logId
        console.log("[AI GenerateObject] Error log created")
      } catch (logError) {
        console.error("[AI GenerateObject] Failed to create error log:", logError)
      }
    }

    // 处理特定的AI SDK错误
    if (error && typeof error === 'object' && 'name' in error && error.name === 'AI_NoObjectGeneratedError') {
      return createCorsResponse(
        {
          error: {
            code: "OBJECT_GENERATION_FAILED",
            message: "Failed to generate valid structured data",
            details: 'message' in error ? String(error.message) : undefined,
            generatedText: 'text' in error ? String(error.text) : undefined,
            traceId: errorLogId,
          }
        },
        { status: 422 },
        undefined,
        true
      )
    }

    return createCorsResponse(
      {
        error: {
          code: ERROR_CODES.INTERNAL_ERROR,
          message: getErrorMessage(ERROR_CODES.INTERNAL_ERROR),
          traceId: errorLogId,
        },
      },
      { status: 500 },
      undefined,
      true
    )
  }
}