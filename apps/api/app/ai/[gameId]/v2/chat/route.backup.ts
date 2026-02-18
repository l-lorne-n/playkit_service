import { type NextRequest, NextResponse } from "next/server"
import { streamText, generateText, Output, NoObjectGeneratedError } from "ai"
import { jsonSchema } from "ai"
import { createChatModel, isErrorResponse } from "@/lib/ai"
import { handleCorsOptions, createCorsResponse, addCorsHeaders } from "@/lib/cors"
import {
  getTokenById,
  updateTokenLastUsed,
  getGame,
  isGameDeveloper,
} from "@/lib/database"
import { logAfterResponse, logImmediately, getBillingInfo } from "@/lib/log-utils"
import { getActiveTemplateByModel } from "@playkit/db/operations/platform-models"
import { recordModelUsage } from "@playkit/db/operations/model-usage"
import { generateUUID } from "@playkit/db/utils"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { calculateCost, chargeByBillingMode } from "@/lib/billing-utils"
import { getWallet } from "@playkit/db/operations/unified-wallet"
import { moderateText } from "@/lib/moderation"
import { resolveModelWithProviderSelection } from "@playkit/db/operations/model-groups"
import type { ProviderSelectionResult } from "@playkit/db/types"
import { MINIMUM_BALANCE_USD } from "@/lib/constants/billing"
import { isValidUUID, looksLikeDeveloperToken } from "@/lib/utils/uuid-validator"
import { captureApiError } from "@playkit/common/sentry"
import { mapBudgetToReasoningEffort } from "@/lib/ai/types"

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

// 记录用量和成本，并根据 billing_mode 扣款
async function recordUsageAndCharge(
  template: any,
  token: any,
  game: any,
  usage: any,
  billingResult: any,
  modelName: string,
  finishReason?: string,
  requestId?: string,
  // Multi-provider tracking
  requestedModelName?: string,
  selectionReason?: "direct" | "weighted" | "failover"
) {
  if (!usage || (!usage.inputTokens && !usage.outputTokens)) {
    console.log("[AI] No usage data available, skipping cost recording")
    return
  }

  const promptTokens = usage.inputTokens || 0
  const completionTokens = usage.outputTokens || 0
  const totalTokens = usage.totalTokens || promptTokens + completionTokens

  const { totalCostUsd, snapshots } = billingResult

  console.log("[AI] Recording usage and charging:", {
    promptTokens,
    completionTokens,
    totalTokens,
    totalCostUsd,
    billingMode: game.billing_mode,
    finishReason,
    requestId,
    selectionReason,
  })

  try {
    // 1. 记录模型使用情况
    const usageRecord = await recordModelUsage({
      templateId: template.id,
      userId: token.user_uuid,
      gameId: game.id,
      modelName: modelName,
      provider: template.provider,
      promptTokens,
      completionTokens,
      totalTokens,
      totalCostUsd,
      inputCostSnapshot: snapshots.inputCostSnapshot,
      outputCostSnapshot: snapshots.outputCostSnapshot,
      usdCostPerCallSnapshot: snapshots.usdCostPerCallSnapshot,
      discountRateSnapshot: snapshots.discountRateSnapshot,
      // Multi-provider tracking
      requestedModelName: requestedModelName || modelName,
      actualTemplateId: template.id,
      selectionReason: selectionReason || "direct",
    })

    // 2. 根据 billing_mode 扣款
    if (totalCostUsd > 0) {
      const billingMode = (game.billing_mode || 'player') as 'player' | 'developer'

      console.log(`[AI] Charging via billing_mode: ${billingMode}`)

      const chargeResult = await chargeByBillingMode(
        billingMode,
        token.user_uuid,     // 玩家 ID
        game.owner_id || game.user_id, // 游戏所有者 (组织或个人开发者，兼容旧数据)
        totalCostUsd,
        {
          gameId: game.id,
          modelUsageId: usageRecord.id,
          modelName: modelName,
          provider: template.provider,
          promptTokens,
          completionTokens,
          totalTokens,
        },
        game.channel_type    // 渠道类型：standalone 使用 unified_wallet，其他使用 channel_wallet
      )

      if (chargeResult.success) {
        console.log(`[AI] Charged $${totalCostUsd.toFixed(6)} from ${chargeResult.chargedUserId}, new balance: $${chargeResult.newBalance.toFixed(6)}`)
      } else {
        console.warn("[AI] Failed to charge wallet:", chargeResult.error)
      }
    }

    console.log("[AI] Usage recorded and charged successfully")
  } catch (error) {
    console.error("[AI] Failed to record usage or charge:", error)
    await captureApiError(error, "/ai/v2/chat", "POST", { operation: "record_usage_charge" })
  }
}

/**
 * 转换 OpenAI 格式的 tools 为 AI SDK 格式
 *
 * OpenAI 格式:
 * [{
 *   type: "function",
 *   function: {
 *     name: "castSpell",
 *     description: "...",
 *     parameters: { type: "object", properties: {...} }
 *   }
 * }]
 *
 * AI SDK 格式:
 * {
 *   castSpell: {
 *     description: "...",
 *     inputSchema: jsonSchema({...})
 *   }
 * }
 */
function convertOpenAIToolsToAISDKTools(openAITools: any[]): Record<string, any> {
  if (!openAITools || openAITools.length === 0) return {}

  const aiSDKTools: Record<string, any> = {}

  for (const openAITool of openAITools) {
    // OpenAI 格式验证
    if (openAITool.type !== 'function' || !openAITool.function) {
      console.warn("[AI] Skipping invalid tool (not OpenAI format):", openAITool)
      continue
    }

    const { name, description, parameters } = openAITool.function

    if (!name || !parameters) {
      console.warn("[AI] Skipping tool without name or parameters:", openAITool)
      continue
    }

    // 转换为 AI SDK 格式 (不使用 tool() 函数，直接创建对象)
    aiSDKTools[name] = {
      description: description || `Tool: ${name}`,
      inputSchema: jsonSchema(parameters),  // 使用 inputSchema 而不是 parameters
      // 注意：不添加 execute 函数，因为 tools 由客户端执行
    }
  }

  return aiSDKTools
}

/**
 * 重构经验：AI 端点通用 onFinish 回调工厂函数
 *
 * 用途：为不同的 AI SDK 函数（streamText/streamObject/generateText/generateObject）
 *       创建统一的 onFinish 回调，避免重复 billing/logging 逻辑
 *
 * 适用场景：
 * - 支持多种 AI SDK 函数的端点
 * - 需要统一 billing/logging 的场景
 * - 减少代码重复，提高可维护性
 *
 * 使用方法：
 * ```typescript
 * const result = streamText({
 *   ...params,
 *   onFinish: createFinishHandler({
 *     startTime,
 *     endpoint,
 *     tokenResult,
 *     game,
 *     model,
 *     messages,
 *     requestBody,
 *     gameId,
 *     isStructuredOutput: false,
 *     hasTools: true,
 *     isStreaming: true,
 *   })
 * })
 * ```
 */
function createFinishHandler(config: {
  startTime: number,
  template: any,
  tokenResult: any,
  game: any,
  model: string,
  messages: any[],
  requestBody: any,
  gameId: string,
  isStructuredOutput: boolean,
  hasTools: boolean,
  isStreaming: boolean,
  billedTo: string,
  billingMode: 'developer' | 'player',
  // Multi-provider tracking
  originalModel?: string,
  selectionReason?: "direct" | "weighted" | "failover",
}) {
  return async (result: any) => {
    const { usage, finishReason, response } = result
    const finalResponseTime = Date.now() - config.startTime

    // 使用简化的计费函数计算成本
    const billingResult = calculateCost({
      template: config.template,
      promptTokens: usage?.inputTokens || 0,
      completionTokens: usage?.outputTokens || 0,
      callCount: 1,
      discountRate: config.game.discount_rate || 1.0,
    })

    // 记录使用量并根据 billing_mode 扣款
    await recordUsageAndCharge(
      config.template,
      config.tokenResult,
      config.game,
      usage,
      billingResult,
      config.model,
      finishReason,
      response?.id,
      // Multi-provider tracking
      config.originalModel,
      config.selectionReason
    )

    // 确定日志 action 类型
    let logAction = "ai_completion"
    if (config.isStructuredOutput) {
      logAction = "ai_structured_completion"
    } else if (config.hasTools && result.toolCalls?.length > 0) {
      logAction = "ai_tool_completion"
    }

    // 记录用户操作日志（异步，不阻塞）
    logAfterResponse({
      userId: config.tokenResult.user_uuid,
      gameId: config.gameId,
      action: logAction,
      details: {
        error: null,
        token: {
          id: config.tokenResult.id,
          type: config.tokenResult.token_type,
          user_uuid: config.tokenResult.user_uuid,
        },
        request: {
          base_url: config.template.base_url,
          messages: config.messages,
          provider: config.template.provider,
          actual_model: config.template.corresponding_model_name,
          client_model: config.model,
          other_params: config.requestBody,
          message_count: Array.isArray(config.messages) ? config.messages.length : 0,
          is_streaming: config.isStreaming,
          has_schema: config.isStructuredOutput,
          has_tools: config.hasTools,
        },
        response: {
          id: response?.id || `chatcmpl-${Date.now()}`,
          model: config.model,
          usage: {
            prompt_tokens: usage?.inputTokens || 0,
            completion_tokens: usage?.outputTokens || 0,
            total_tokens: usage?.totalTokens || 0
          },
          status: 200,
          finish_reason: finishReason,
          response_time: finalResponseTime,
          text_length: result.text?.length,
          tool_calls: result.toolCalls,
        },
      },
      billedTo: config.billedTo,
      billingMode: config.billingMode,
    })
  }
}

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true)
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ gameId: string }> }) {
  const startTime = Date.now()
  const { gameId } = await params

  // 验证 gameId 格式
  if (!isValidUUID(gameId)) {
    const errorCode = looksLikeDeveloperToken(gameId)
      ? ERROR_CODES.INVALID_GAME_ID_DEV_TOKEN
      : ERROR_CODES.INVALID_GAME_ID

    console.error("[AI Chat] Invalid game ID:", gameId)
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
      console.error("[AI Chat] Error:", ERROR_CODES.AUTH_MISSING_HEADER, getErrorMessage(ERROR_CODES.AUTH_MISSING_HEADER))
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
      console.error("[AI Chat] Error:", ERROR_CODES.AUTH_INVALID_TOKEN, getErrorMessage(ERROR_CODES.AUTH_INVALID_TOKEN))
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
      console.error("[AI Chat] Error:", ERROR_CODES.GAME_NOT_FOUND, getErrorMessage(ERROR_CODES.GAME_NOT_FOUND))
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

    // 计算日志的费用归属
    const { billedTo, billingMode } = getBillingInfo(game, tokenResult.user_uuid)

    // 解析请求体
    requestBody = await request.json()
    let {
      model,
      messages,
      stream = false,
      temperature,
      maxTokens,
      topP,
      stop,
      seed,
      presencePenalty,
      frequencyPenalty,

      // Structured output parameters (from /generateObject)
      schema,              // JSON Schema for structured output
      output,              // 'object' | 'array' | 'enum' | 'no-schema'
      schemaName,          // Optional schema name
      schemaDescription,   // Optional schema description
      enum: enumValues,    // For enum output type

      // Standard OpenAI tool calling parameters (client handles tool execution)
      tools,               // Standard OpenAI tools format
      tool_choice,         // Standard OpenAI tool_choice: 'auto' | 'required' | 'none' | { type: 'function', function: { name: string }}

      // Thinking/Reasoning configuration
      thinking,            // { enabled?: boolean, budgetTokens?: number, reasoningEffort?: string, thinkingBudget?: number }
    } = requestBody

    if (!model) {
      console.error("[AI Chat] Error:", ERROR_CODES.MISSING_PARAMS, "Model parameter is required")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Model parameter is required" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MISSING_PARAMS,
            message: "Model parameter is required",
            traceId: errorLogId,
          },
        },
        { status: 400 },
        undefined,
        true
      )
    }

    // Validate messages
    if (!messages || !Array.isArray(messages)) {
      console.error("[AI Chat] Error:", ERROR_CODES.MISSING_PARAMS, "Messages array is required")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Messages array is required" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MISSING_PARAMS,
            message: "Messages array is required",
            traceId: errorLogId,
          },
        },
        { status: 400 },
        undefined,
        true
      )
    }

    // Validate schema parameters if provided
    if (schema) {
      // Check if output type is valid
      if (output && !['object', 'array', 'enum', 'no-schema'].includes(output)) {
        console.error("[AI Chat] Error:", ERROR_CODES.MISSING_PARAMS, "Invalid output type. Must be 'object', 'array', 'enum', or 'no-schema'")
        const errorLogId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Invalid output type" } },
        })
        return createCorsResponse(
          {
            error: {
              code: ERROR_CODES.MISSING_PARAMS,
              message: "Invalid output type. Must be 'object', 'array', 'enum', or 'no-schema'",
              traceId: errorLogId,
            },
          },
          { status: 400 },
          undefined,
          true
        )
      }

      // For enum output, require enum values
      if (output === 'enum' && (!enumValues || !Array.isArray(enumValues) || enumValues.length === 0)) {
        console.error("[AI Chat] Error:", ERROR_CODES.MISSING_PARAMS, "Enum values are required for enum output type")
        const errorLogId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Enum values are required for enum output type" } },
        })
        return createCorsResponse(
          {
            error: {
              code: ERROR_CODES.MISSING_PARAMS,
              message: "Enum values are required for enum output type",
              traceId: errorLogId,
            },
          },
          { status: 400 },
          undefined,
          true
        )
      }
    }

    // Check for unsupported combination: tools + schema
    if (tools && schema) {
      console.error("[AI Chat] Error:", ERROR_CODES.INCOMPATIBLE_PARAMETERS, "Tools and structured output cannot be used together")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.INCOMPATIBLE_PARAMETERS, message: "Tools and structured output cannot be used together" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.INCOMPATIBLE_PARAMETERS,
            message: "Tools and structured output cannot be used together. Use either 'tools' for tool calling or 'schema' for structured output, not both.",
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
      console.error("[AI Chat] Error:", ERROR_CODES.MODEL_NOT_FOUND, `Model '${model}' not found or not active`)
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
      console.error("[AI Chat] Error:", ERROR_CODES.MODEL_NOT_AVAILABLE, "Model is not currently active")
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

    // 验证Token访问权限（从proxy复制）
    if (tokenResult.game_id !== null && tokenResult.game_id !== gameId) {
      console.error("[AI Chat] Error:", ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH, getErrorMessage(ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH))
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

    // 检查游戏是否被暂停（从proxy复制）
// 检查游戏是否被暂停（从proxy复制）
if (game.is_suspended) {
  console.error("[AI Chat] Error:", ERROR_CODES.GAME_SUSPENDED, getErrorMessage(ERROR_CODES.GAME_SUSPENDED))

  // 不再创建日志，只生成traceId
  const traceId = generateUUID()

  return createCorsResponse(
    {
      error: {
        code: ERROR_CODES.GAME_SUSPENDED,
        message: getErrorMessage(ERROR_CODES.GAME_SUSPENDED),
        traceId: "GAME_SUSPENDED",
      },
    },
    { status: 403 },
    undefined,
    true
  )
}


    // 根据 billing_mode 检查钱包余额
    // player 模式: 检查玩家钱包
    // developer 模式: 检查开发者钱包
    const effectiveBillingMode = (game.billing_mode || 'player') as 'player' | 'developer'
    const walletUserId = effectiveBillingMode === 'developer' ? game.user_id : tokenResult.user_uuid

    console.log(`[AI] Checking wallet balance for billing_mode=${effectiveBillingMode}, userId=${walletUserId}`)

    const wallet = await getWallet(walletUserId)
    if (!wallet) {
      const errorCode = effectiveBillingMode === 'developer'
        ? "DEVELOPER_WALLET_NOT_FOUND"
        : ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT
      const errorMessage = effectiveBillingMode === 'developer'
        ? "开发者钱包不存在"
        : getErrorMessage(ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT)

      console.error(`[AI Chat] Error: ${errorCode}`)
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

      console.error(`[AI Chat] Error: ${errorCode}`)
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

      console.error(`[AI Chat] Error: ${errorCode}, balance: ${currentBalance}`)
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
    await updateTokenLastUsed(tokenResult)

    // 解密API密钥（getActiveTemplateByModel已经解密）
    const decryptedApiKey = template.api_key

    // ========== 输入内容审核 ==========
    let inputModeration: { flagged: boolean; category_scores: any } | null = null
    if (game.enable_input_moderation) {
      try {
        // 提取用户消息内容
        const userContent = messages
          .filter((msg: any) => msg.role === 'user')
          .map((msg: any) => {
            if (typeof msg.content === 'string') return msg.content
            if (Array.isArray(msg.content)) {
              return msg.content
                .filter((part: any) => part.type === 'text')
                .map((part: any) => part.text)
                .join(' ')
            }
            return ''
          })
          .join('\n')

        if (userContent.trim()) {
          const moderationResult = await moderateText(userContent)
          inputModeration = {
            flagged: moderationResult.results[0]?.flagged || false,
            category_scores: moderationResult.results[0]?.category_scores || {}
          }

          // 如果策略是 'error' 且内容被标记，返回错误
          if (inputModeration.flagged && game.input_moderation_strategy === 'error') {
            const errorLogId = await logImmediately({
              userId: tokenResult.user_uuid,
              gameId,
              action: "ai_error",
              details: {
                error: {
                  code: ERROR_CODES.MODERATION_FLAGGED,
                  message: getErrorMessage(ERROR_CODES.MODERATION_FLAGGED)
                },
                moderation: { input: inputModeration }
              },
            })
            return createCorsResponse(
              {
                error: {
                  code: ERROR_CODES.MODERATION_FLAGGED,
                  message: getErrorMessage(ERROR_CODES.MODERATION_FLAGGED),
                  traceId: errorLogId,
                },
                moderation: { input: inputModeration }
              },
              { status: 400 },
              undefined,
              true
            )
          }
        }
      } catch (moderationError) {
        console.error('[AI] Input moderation failed:', moderationError)
        // 审核服务失败时放行，记录日志
      }
    }

    // 创建AI SDK模型实例
    const configuredModel = createChatModel(template, decryptedApiKey)

    // 检查是否返回了错误响应（如区域限制）
    if (isErrorResponse(configuredModel)) {
      return configuredModel
    }

    // 过滤掉没有content的消息（特别是空的assistant消息）
    const validMessages = messages.filter((msg: any) => {
      // 确保消息有content字段且不为空
      return msg.content !== undefined && msg.content !== null && msg.content !== ''
    })

    // 准备AI SDK参数
    const aiParams: any = {
      model: configuredModel,
      messages: validMessages,
    }

    // 构建thinking/reasoning的providerOptions（统一使用budgetTokens）
    if (thinking && thinking.enabled && thinking.budgetTokens) {
      const provider = template.provider.toLowerCase()
      const budgetTokens = thinking.budgetTokens

      if (provider === 'anthropic' || provider === 'compatible') {
        // Anthropic extended thinking - 最小1024 tokens
        aiParams.providerOptions = {
          anthropic: {
            thinking: {
              type: 'enabled',
              budgetTokens: Math.max(1024, budgetTokens)
            }
          }
        }
      } else if (provider === 'openai') {
        // OpenAI reasoning - 映射budgetTokens到reasoningEffort
        aiParams.providerOptions = {
          openai: {
            reasoningEffort: mapBudgetToReasoningEffort(budgetTokens)
          }
        }
      } else if (provider === 'google') {
        // Google Gemini thinking config
        aiParams.providerOptions = {
          google: {
            thinkingConfig: {
              thinkingBudget: budgetTokens
            }
          }
        }
      }
    }

    // 添加可选参数
    // if (temperature !== undefined) aiParams.temperature = temperature
    // if (maxTokens !== undefined) aiParams.maxTokens = maxTokens
    // if (topP !== undefined) aiParams.topP = topP
    // if (stop !== undefined) aiParams.stopSequences = Array.isArray(stop) ? stop : [stop]
    // if (seed !== undefined) aiParams.seed = seed
    // if (presencePenalty !== undefined) aiParams.presencePenalty = presencePenalty
    // if (frequencyPenalty !== undefined) aiParams.frequencyPenalty = frequencyPenalty

    // Determine execution mode and prepare additional parameters
    const useStructuredOutput = !!schema
    const useTools = !!tools && !schema // tools don't work with structured output

    // Convert OpenAI tools format to AI SDK format
    if (useTools) {
      aiParams.tools = convertOpenAIToolsToAISDKTools(tools)
      if (tool_choice) {
        aiParams.toolChoice = tool_choice
      }
    }

    // Prepare structured output parameters if schema provided (using new Output API)
    let structuredOutputParams: any = {}
    if (useStructuredOutput) {
      if (output === 'enum') {
        // Output.choice() for enum output type
        structuredOutputParams.output = Output.choice({
          ...(schemaName && { name: schemaName }),
          ...(schemaDescription && { description: schemaDescription }),
          options: enumValues
        })
      } else if (output === 'no-schema') {
        // Output.json() for unstructured JSON output
        structuredOutputParams.output = Output.json({
          ...(schemaName && { name: schemaName }),
          ...(schemaDescription && { description: schemaDescription })
        })
      } else if (output === 'array') {
        // Output.array() for array output type - schema defines element shape
        structuredOutputParams.output = Output.array({
          ...(schemaName && { name: schemaName }),
          ...(schemaDescription && { description: schemaDescription }),
          element: jsonSchema(schema)
        })
      } else {
        // Output.object() for object output (default)
        structuredOutputParams.output = Output.object({
          ...(schemaName && { name: schemaName }),
          ...(schemaDescription && { description: schemaDescription }),
          schema: jsonSchema(schema)
        })
      }
    }

    if (stream) {
      // 流式响应
      if (useStructuredOutput) {
        // Structured output streaming with streamText + Output (replacing deprecated streamObject)
        const result = streamText({
          ...aiParams,
          ...structuredOutputParams,
          onFinish: createFinishHandler({
            startTime,
            template,
            tokenResult,
            game,
            model,
            messages: validMessages,
            requestBody,
            gameId,
            isStructuredOutput: true,
            hasTools: false,
            isStreaming: true,
            billedTo,
            billingMode,
            // Multi-provider tracking
            originalModel,
            selectionReason,
          }),
          onError: ({ error }) => {
            console.error(`[AI] Structured output streaming error in model ${model}:`, error)
          }
        })

        // Return structured object stream - partialOutputStream streams partial objects
        return result.toTextStreamResponse()
      }

      // Standard chat streaming with streamText (with optional tools)
      const result = streamText({
        ...aiParams,
        onFinish: createFinishHandler({
          startTime,
          template,
          tokenResult,
          game,
          model,
          messages: validMessages,
          requestBody,
          gameId,
          isStructuredOutput: false,
          hasTools: useTools,
          isStreaming: true,
          billedTo,
          billingMode,
          // Multi-provider tracking
          originalModel,
          selectionReason,
        }),
        onError: ({ error }) => {
          const errorTime = Date.now() - startTime
          console.error(`[AI] Error in model ${model}:`, error)

          // 检查是否为超时错误
          const isTimeoutError = error instanceof Error && (
            error.name === 'TimeoutError' ||
            error.message.includes('timeout') ||
            error.message.includes('aborted due to timeout') ||
            error.message.includes('operation was aborted')
          )

          // 判断Provider错误（匹配proxy端点的逻辑）
          const isProviderError = error instanceof Error && (
            error.message.includes('API key') ||
            error.message.includes('authentication') ||
            error.message.includes('rate limit') ||
            error.message.includes('quota') ||
            error.message.includes('model') ||
            error.message.includes('provider') ||
            error.message.includes('API') ||
            error.message.includes('request failed') ||
            error.name === 'AISDKError' ||
            error.cause || // AI SDK错误通常有cause属性
            /40[0-9]|50[0-9]/.test(error.message) // HTTP状态码
          )

          // 选择适当的错误码（优先级：超时 > Provider错误 > 内部错误）
          const errorCode = isTimeoutError
            ? ERROR_CODES.TIMEOUT_REACHED
            : (isProviderError
              ? ERROR_CODES.PROVIDER_ERROR
              : ERROR_CODES.INTERNAL_ERROR)

          // 记录用户操作错误日志 - AI流式错误（异步，不阻塞）
          logAfterResponse({
            userId: tokenResult.user_uuid,
            gameId,
            action: "ai_error",
            details: {
              error: {
                message: error instanceof Error ? error.message : String(error),
                response_time: errorTime,
                error_code: errorCode,
              },
              token: {
                id: tokenResult.id,
                type: tokenResult.token_type,
                user_uuid: tokenResult.user_uuid,
              },
              request: {
                base_url: template.base_url,
                messages: messages,
                provider: template.provider,
                actual_model: template.corresponding_model_name,
                client_model: model,
                other_params: requestBody,
                message_count: Array.isArray(messages) ? messages.length : 0,
                is_streaming: true,
              },
              response: {
                is_streaming: true,
                error_details: error instanceof Error ? error.stack || error.message : String(error)
              },
            },
            billedTo,
            billingMode,
          })
        }
      })

      // 返回OpenAI兼容的流式响应
      const streamResponse = result.toUIMessageStreamResponse()

      // 添加 CORS 头到流式响应
      const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
        'Access-Control-Allow-Credentials': 'false',
      }

      Object.entries(corsHeaders).forEach(([key, value]) => {
        streamResponse.headers.set(key, value)
      })

      return streamResponse
    } else {
      // 非流式响应
      if (useStructuredOutput) {
        // Structured output with generateText + Output (replacing deprecated generateObject)
        const result = await generateText({
          ...aiParams,
          ...structuredOutputParams,
          abortSignal: AbortSignal.timeout(60000),
        })

        // 复用 billing/logging 逻辑
        const handler = createFinishHandler({
          startTime,
          template,
          tokenResult,
          game,
          model,
          messages: validMessages,
          requestBody,
          gameId,
          isStructuredOutput: true,
          hasTools: false,
          isStreaming: false,
          billedTo,
          billingMode,
          // Multi-provider tracking
          originalModel,
          selectionReason,
        })
        await handler(result)

        // 返回 OpenAI-compatible structured output response
        // Note: generateText with output returns result.output (not result.object)
        return createCorsResponse({
          id: result.response?.id || `chatcmpl-${Date.now()}`,
          object: "chat.completion",
          created: Math.floor((result.response?.timestamp?.getTime() || Date.now()) / 1000),
          model: model,
          choices: [{
            index: 0,
            message: {
              role: 'assistant',
              content: JSON.stringify(result.output), // Structured output as JSON string
            },
            finish_reason: result.finishReason
          }],
          usage: {
            prompt_tokens: result.usage?.inputTokens || 0,
            completion_tokens: result.usage?.outputTokens || 0,
            total_tokens: result.usage?.totalTokens || 0
          }
        }, undefined, undefined, true)
      }

      // Standard chat with generateText (with optional tools)
      const result = await generateText({
        ...aiParams,
        abortSignal: AbortSignal.timeout(60000),
      })

      // 复用 billing/logging 逻辑
      const handler = createFinishHandler({
        startTime,
        template,
        tokenResult,
        game,
        model,
        messages: validMessages,
        requestBody,
        gameId,
        isStructuredOutput: false,
        hasTools: useTools,
        isStreaming: false,
        billedTo,
        billingMode,
        // Multi-provider tracking
        originalModel,
        selectionReason,
      })
      await handler(result)

      // ========== 输出内容审核（仅非流式）==========
      let outputModeration: { flagged: boolean; category_scores: any } | null = null
      if (game.enable_output_moderation && result.text) {
        try {
          const outputModerationResult = await moderateText(result.text)
          outputModeration = {
            flagged: outputModerationResult.results[0]?.flagged || false,
            category_scores: outputModerationResult.results[0]?.category_scores || {}
          }

          // 如果策略是 'error' 且内容被标记，返回错误
          if (outputModeration.flagged && game.output_moderation_strategy === 'error') {
            const errorLogId = await logImmediately({
              userId: tokenResult.user_uuid,
              gameId,
              action: "ai_error",
              details: {
                error: {
                  code: ERROR_CODES.OUTPUT_MODERATION_FLAGGED,
                  message: getErrorMessage(ERROR_CODES.OUTPUT_MODERATION_FLAGGED)
                },
                moderation: {
                  ...(inputModeration && { input: inputModeration }),
                  output: outputModeration
                }
              },
            })
            return createCorsResponse(
              {
                error: {
                  code: ERROR_CODES.OUTPUT_MODERATION_FLAGGED,
                  message: getErrorMessage(ERROR_CODES.OUTPUT_MODERATION_FLAGGED),
                  traceId: errorLogId,
                },
                moderation: {
                  ...(inputModeration && { input: inputModeration }),
                  output: outputModeration
                }
              },
              { status: 400 },
              undefined,
              true
            )
          }
        } catch (moderationError) {
          console.error('[AI] Output moderation failed:', moderationError)
          // 审核服务失败时放行，记录日志
        }
      }

      // 构建 moderation 信息（如果有）
      const moderationInfo = (inputModeration || outputModeration) ? {
        moderation: {
          ...(inputModeration && { input: inputModeration }),
          ...(outputModeration && { output: outputModeration })
        }
      } : {}

      // 返回 OpenAI-compatible chat completion response
      const responseData: any = {
        id: result.response?.id || `chatcmpl-${Date.now()}`,
        object: "chat.completion",
        created: Math.floor((result.response?.timestamp?.getTime() || Date.now()) / 1000),
        model: model,
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: result.text || '',
            // 添加 tool_calls 如果 LLM 决定调用工具
            ...(result.toolCalls && result.toolCalls.length > 0 ? {
              tool_calls: result.toolCalls.map((tc: any) => ({
                id: tc.toolCallId,
                type: 'function',
                function: {
                  name: tc.toolName,
                  arguments: JSON.stringify(tc.args)
                }
              }))
            } : {})
          },
          finish_reason: result.finishReason
        }],
        usage: {
          prompt_tokens: result.usage?.inputTokens || 0,
          completion_tokens: result.usage?.outputTokens || 0,
          total_tokens: result.usage?.totalTokens || 0
        },
        ...moderationInfo
      }

      return createCorsResponse(responseData, undefined, undefined, true)
    }

  } catch (error) {
    console.error("[AI] Request failed:", error)
    await captureApiError(error, "/ai/v2/chat", "POST", { gameId })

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

    // 检查是否为超时错误
    const isTimeoutError = error instanceof Error && (
      error.name === 'TimeoutError' ||
      error.message.includes('timeout') ||
      error.message.includes('aborted due to timeout') ||
      error.message.includes('operation was aborted')
    )

    // 检查 AI SDK 特定错误类型

    // 1. Structured output 错误 - 无法生成有效的结构化数据
    if (NoObjectGeneratedError.isInstance(error)) {
      if (tokenResult?.user_uuid) {
        const logId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: {
            error: {
              code: "OBJECT_GENERATION_FAILED",
              message: "Failed to generate valid structured data",
              details: error.message,
            },
          },
        })
        if (logId) errorLogId = logId
      }

      return createCorsResponse(
        {
          error: {
            code: "OBJECT_GENERATION_FAILED",
            message: "Failed to generate valid structured data according to the provided schema",
            details: error.message,
            traceId: errorLogId,
          }
        },
        { status: 422 },
        undefined,
        true
      )
    }

    // 2. Tool calling 错误 - 工具不存在
    if (error instanceof Error && error.name === 'AI_NoSuchToolError') {
      if (tokenResult?.user_uuid) {
        const logId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: {
            error: {
              code: "TOOL_NOT_FOUND",
              message: "The model tried to call a tool that doesn't exist",
              details: error.message,
            },
          },
        })
        if (logId) errorLogId = logId
      }

      return createCorsResponse(
        {
          error: {
            code: "TOOL_NOT_FOUND",
            message: "The model attempted to call a tool that doesn't exist in the provided tools list",
            details: error.message,
            traceId: errorLogId,
          }
        },
        { status: 400 },
        undefined,
        true
      )
    }

    // 3. Tool calling 错误 - 工具输入无效
    if (error instanceof Error && error.name === 'AI_InvalidToolInputError') {
      if (tokenResult?.user_uuid) {
        const logId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: {
            error: {
              code: "INVALID_TOOL_INPUT",
              message: "The model provided invalid parameters for a tool",
              details: error.message,
            },
          },
        })
        if (logId) errorLogId = logId
      }

      return createCorsResponse(
        {
          error: {
            code: "INVALID_TOOL_INPUT",
            message: "The model provided invalid parameters for a tool call",
            details: error.message,
            traceId: errorLogId,
          }
        },
        { status: 400 },
        undefined,
        true
      )
    }

    // 选择适当的错误码和状态码（通用错误）
    const errorCode = isTimeoutError ? ERROR_CODES.TIMEOUT_REACHED : ERROR_CODES.INTERNAL_ERROR
    const statusCode = isTimeoutError ? 504 : 500

    // 记录用户操作错误日志 - AI请求失败
    if (tokenResult?.user_uuid) {
      try {
        const logId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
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
              base_url: requestBody?.model ? "template-based" : "unknown",
              messages: requestBody?.messages || null,
              provider: "unknown",
              actual_model: "unknown",
              client_model: requestBody?.model || "unknown",
              other_params: requestBody || null,
              message_count: Array.isArray(requestBody?.messages) ? requestBody.messages.length : 0,
              is_streaming: requestBody?.stream || false,
            },
            response: {
              is_streaming: requestBody?.stream || false,
              error_details: error instanceof Error ? error.stack || error.message : String(error)
            },
          },
        })
        if (logId) errorLogId = logId
        console.log("[AI] Error log created")
      } catch (logError) {
        console.error("[AI] Failed to create error log:", logError)
      }
    }

    return createCorsResponse(
      {
        error: {
          code: errorCode,
          message: getErrorMessage(errorCode),
          traceId: errorLogId,
        },
      },
      { status: statusCode },
      undefined,
      true
    )
  }
}