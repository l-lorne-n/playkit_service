import { type NextRequest, NextResponse } from "next/server"
import { streamText, generateText } from "ai"
import { createChatModel, isErrorResponse } from "@/lib/ai"
import { handleCorsOptions, createCorsResponse, addCorsHeaders } from "@/lib/cors"
import {
  getTokenById,
  updateTokenLastUsed,
  getGame,
  isGameDeveloper,
} from "@playkit/db"
import { logAfterResponse, logImmediately, getBillingInfo } from "@/lib/log-utils"
import { getActiveTemplateByModel } from "@playkit/db"
import { recordModelUsage } from "@playkit/db"
import { generateUUID } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { filterValidMessages } from "@/lib/ai/handler/chat-handler"
import { AIErrors } from "@/lib/ai/response/error-response"
import { calculateCost, chargeByBillingMode } from "@/lib/billing-utils"
import { getWallet } from "@playkit/db"
import { moderateText } from "@/lib/moderation"
import { resolveModelWithLoopDetection } from "@playkit/db"
import { resolveModelWithProviderSelection } from "@playkit/db"
import type { ProviderSelectionResult } from "@playkit/db"
import { MINIMUM_BALANCE_USD } from "@/lib/constants/billing"
import { isValidUUID, looksLikeDeveloperToken } from "@/lib/utils/uuid-validator"
import { captureApiError } from "@playkit/common/sentry"
import { getSDKInfo } from "@/lib/sdk-utils"
import { checkModelUnlockByName } from "@playkit/db"
import { createTimeoutController, isTimeoutError as checkTimeoutError } from "@/lib/utils/timeout-controller"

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
      inputCostSnapshot: snapshots.inputCostUsdPerMtokSnapshot,
      outputCostSnapshot: snapshots.outputCostUsdPerMtokSnapshot,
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
    await captureApiError(error, "/ai/v1/chat", "POST", { operation: "record_usage_charge" })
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
    let { model, messages, stream = false, temperature, maxTokens, topP, stop, seed, presencePenalty, frequencyPenalty } = requestBody

    if (!model) {
      console.error("[AI Chat] Error:", ERROR_CODES.MISSING_PARAMS, "Model parameter is required")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Model parameter is required" } },
        billedTo,
        billingMode,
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

    if (!messages || !Array.isArray(messages)) {
      console.error("[AI Chat] Error:", ERROR_CODES.MISSING_PARAMS, "Messages array is required")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Messages array is required" } },
        billedTo,
        billingMode,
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

    // 使用多 Provider 支持的模型解析
    // resolveModelWithProviderSelection 内部已处理模型重路由和循环检测
    const originalModel = model
    const providerSelection = await resolveModelWithProviderSelection(model)

    if (!providerSelection) {
      console.error("[AI Chat] Error:", ERROR_CODES.MODEL_NOT_FOUND, `Model '${model}' not found or not active`)
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MODEL_NOT_FOUND, message: `Model '${model}' not found or not active` } },
        billedTo,
        billingMode,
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

    const { template: selectedTemplate, group, selectionReason, alternatives } = providerSelection

    // 记录 Provider 选择日志
    if (group) {
      console.log(`[MULTI-PROVIDER] Selected ${selectedTemplate.provider} (weight=${selectedTemplate.weight}) for model ${model} | Reason: ${selectionReason} | Alternatives: ${alternatives.length}`)
    } else if (selectedTemplate.model_name !== originalModel) {
      console.log(`[MODEL-REROUTE] ${originalModel} -> ${selectedTemplate.model_name} | Game: ${gameId}`)
    }

    // ========== 模型解锁检查 ==========
    // Check if the model requires unlock and if it's unlocked for this game's title
    // Only check for models in a group, use group.model_name since that's the canonical name
    if (group) {
      const unlockCheck = await checkModelUnlockByName(gameId, group.model_name, game?.title_id ? { titleId: game.title_id } : undefined)
      if (!unlockCheck.allowed) {
        console.error("[AI Chat] Error:", ERROR_CODES.MODEL_LOCKED, `Model '${group.model_name}' requires unlock for this title`)
        const errorLogId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: {
            error: {
              code: ERROR_CODES.MODEL_LOCKED,
              message: `Model '${group.model_name}' requires unlock. Please purchase unlock to use this model.`,
              unlockPriceUsd: unlockCheck.unlockPriceUsd,
              modelGroupId: unlockCheck.modelGroupId,
            }
          },
          billedTo,
          billingMode,
        })
        return createCorsResponse(
          {
            error: {
              code: ERROR_CODES.MODEL_LOCKED,
              message: `Model '${group.model_name}' requires unlock. Please purchase unlock to use this model.`,
              traceId: errorLogId,
              details: {
                unlockPriceUsd: unlockCheck.unlockPriceUsd,
                modelGroupId: unlockCheck.modelGroupId,
              },
            },
          },
          { status: 403 },
          undefined,
          true
        )
      }
    }

    // Re-assign template from providerSelection after unlock check
    const template = selectedTemplate

    // ========== 多模态输入验证 ==========
    // 从 group 读取输入能力配置（模型级别设置）
    const supportsImageInput = group?.supports_image_input ?? false
    const maxInputImages = group?.max_input_images
    const supportsAudioInput = group?.supports_audio_input ?? false
    const maxInputAudios = group?.max_input_audios

    // 计算消息中的图像和音频数量
    let imageCount = 0
    let audioCount = 0
    for (const msg of messages) {
      if (Array.isArray(msg.content)) {
        for (const part of msg.content) {
          if (part.type === 'image' || part.type === 'image_url') {
            imageCount++
          } else if (part.type === 'audio' || part.type === 'input_audio') {
            audioCount++
          }
        }
      }
    }

    // 图像输入验证
    if (imageCount > 0) {
      // 检查模型是否支持图像输入
      if (!supportsImageInput) {
        console.error("[AI Chat] Error:", ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED, "This model does not support image input")
        const errorLogId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: { error: { code: ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED, message: getErrorMessage(ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED) } },
          billedTo,
          billingMode,
        })
        return createCorsResponse(
          {
            error: {
              code: ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED,
              message: getErrorMessage(ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED),
              traceId: errorLogId,
            },
          },
          { status: 400 },
          undefined,
          true
        )
      }

      // 检查图像数量是否超过限制
      if (maxInputImages !== null && maxInputImages !== undefined && imageCount > maxInputImages) {
        console.error("[AI Chat] Error:", ERROR_CODES.TOO_MANY_INPUT_IMAGES, `This model supports a maximum of ${maxInputImages} input images, but ${imageCount} were provided`)
        const errorLogId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: { 
            error: { 
              code: ERROR_CODES.TOO_MANY_INPUT_IMAGES, 
              message: getErrorMessage(ERROR_CODES.TOO_MANY_INPUT_IMAGES),
              maxAllowed: maxInputImages,
              provided: imageCount,
            } 
          },
          billedTo,
          billingMode,
        })
        return createCorsResponse(
          {
            error: {
              code: ERROR_CODES.TOO_MANY_INPUT_IMAGES,
              message: getErrorMessage(ERROR_CODES.TOO_MANY_INPUT_IMAGES).replace('{max}', String(maxInputImages)),
              traceId: errorLogId,
            },
          },
          { status: 400 },
          undefined,
          true
        )
      }
    }

    // 音频输入验证
    if (audioCount > 0) {
      // 检查模型是否支持音频输入
      if (!supportsAudioInput) {
        console.error("[AI Chat] Error:", ERROR_CODES.AUDIO_INPUT_NOT_SUPPORTED, "This model does not support audio input")
        const errorLogId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: { error: { code: ERROR_CODES.AUDIO_INPUT_NOT_SUPPORTED, message: getErrorMessage(ERROR_CODES.AUDIO_INPUT_NOT_SUPPORTED) } },
          billedTo,
          billingMode,
        })
        return createCorsResponse(
          {
            error: {
              code: ERROR_CODES.AUDIO_INPUT_NOT_SUPPORTED,
              message: getErrorMessage(ERROR_CODES.AUDIO_INPUT_NOT_SUPPORTED),
              traceId: errorLogId,
            },
          },
          { status: 400 },
          undefined,
          true
        )
      }

      // 检查音频数量是否超过限制
      if (maxInputAudios !== null && maxInputAudios !== undefined && audioCount > maxInputAudios) {
        console.error("[AI Chat] Error:", ERROR_CODES.TOO_MANY_INPUT_AUDIOS, `This model supports a maximum of ${maxInputAudios} input audios, but ${audioCount} were provided`)
        const errorLogId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: { 
            error: { 
              code: ERROR_CODES.TOO_MANY_INPUT_AUDIOS, 
              message: getErrorMessage(ERROR_CODES.TOO_MANY_INPUT_AUDIOS),
              maxAllowed: maxInputAudios,
              provided: audioCount,
            } 
          },
          billedTo,
          billingMode,
        })
        return createCorsResponse(
          {
            error: {
              code: ERROR_CODES.TOO_MANY_INPUT_AUDIOS,
              message: getErrorMessage(ERROR_CODES.TOO_MANY_INPUT_AUDIOS).replace('{max}', String(maxInputAudios)),
              traceId: errorLogId,
            },
          },
          { status: 400 },
          undefined,
          true
        )
      }
    }

    // 验证模板是否激活
    if (!template.is_active) {
      console.error("[AI Chat] Error:", ERROR_CODES.MODEL_NOT_AVAILABLE, "Model is not currently active")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MODEL_NOT_AVAILABLE, message: "Model is not currently active" } },
        billedTo,
        billingMode,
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
        billedTo,
        billingMode,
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
  console.error("[AI Chat] Error:", ERROR_CODES.GAME_SUSPENDED, getErrorMessage(ERROR_CODES.GAME_SUSPENDED))

  // 不再创建日志，只生成traceId
  const traceId = generateUUID()

  return createCorsResponse(
    {
      error: {
        code: ERROR_CODES.GAME_SUSPENDED,
        message: getErrorMessage(ERROR_CODES.GAME_SUSPENDED),
        traceId: traceId,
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
        billedTo,
        billingMode,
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
        billedTo,
        billingMode,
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
        billedTo,
        billingMode,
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
    if (!decryptedApiKey) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.CONFIGURATION_ERROR,
            message: "Model API key not configured",
            traceId: generateUUID(),
          },
        },
        { status: 500 },
        undefined,
        true
      )
    }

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
              billedTo,
              billingMode,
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
    const modelResult = createChatModel(template, decryptedApiKey)

    // 检查是否返回了错误响应
    if (isErrorResponse(modelResult)) {
      return modelResult as Response
    }
    const configuredModel = modelResult

    // 过滤+校验消息形状：与 v2 共用 filterValidMessages，统一错误码 INVALID_MESSAGES_SHAPE / EMPTY_MESSAGES
    const {
      validMessages,
      invalidParts: v1InvalidParts,
      invalidMessages: v1InvalidMessages,
    } = filterValidMessages(messages)

    if (v1InvalidParts.length > 0) {
      const first = v1InvalidParts[0]
      const detail = `messages[${first.messageIndex}].content[${first.partIndex}]: ${first.reason}` +
        (v1InvalidParts.length > 1 ? ` (and ${v1InvalidParts.length - 1} more invalid part(s))` : '')
      return AIErrors.invalidMessagesShape(detail)
    }

    if (v1InvalidMessages.length > 0 && validMessages.length === 0) {
      const first = v1InvalidMessages[0]
      return AIErrors.invalidMessagesShape(`messages[${first.messageIndex}]: ${first.reason}`)
    }

    if (validMessages.length === 0) {
      return AIErrors.emptyMessages()
    }

    // 准备AI SDK参数
    const aiParams: any = {
      model: configuredModel,
      messages: validMessages,
    }

    // 添加可选参数
    // if (temperature !== undefined) aiParams.temperature = temperature
    // if (maxTokens !== undefined) aiParams.maxTokens = maxTokens
    // if (topP !== undefined) aiParams.topP = topP
    // if (stop !== undefined) aiParams.stopSequences = Array.isArray(stop) ? stop : [stop]
    // if (seed !== undefined) aiParams.seed = seed
    // if (presencePenalty !== undefined) aiParams.presencePenalty = presencePenalty
    // if (frequencyPenalty !== undefined) aiParams.frequencyPenalty = frequencyPenalty

    if (stream) {
      // 流式响应
      const timeout = createTimeoutController(startTime, "streamText")
      const result = streamText({
        ...aiParams,
        abortSignal: timeout.signal,
        onFinish: async ({ text, usage, finishReason, response }) => {
          timeout.cleanup()
          const finalResponseTime = Date.now() - startTime

          // 使用简化的计费函数计算成本
          const billingResult = calculateCost({
            template: template,
            promptTokens: usage?.inputTokens || 0,
            completionTokens: usage?.outputTokens || 0,
            callCount: 1,
            discountRate: game.discount_rate || 1.0,
          })

          // 记录使用量并根据 billing_mode 扣款
          await recordUsageAndCharge(
            template,
            tokenResult,
            game,
            usage,
            billingResult,
            model,
            finishReason,
            response?.id,
            // Multi-provider tracking
            originalModel,
            selectionReason
          )

          // 记录用户操作日志 - AI流式完成（异步，不阻塞）
          logAfterResponse({
            userId: tokenResult.user_uuid,
            gameId,
            action: "ai_completion",
            details: {
              error: null,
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
                id: response?.id || `chatcmpl-${Date.now()}`,
                model: model,
                usage: {
                  prompt_tokens: usage?.inputTokens || 0,
                  completion_tokens: usage?.outputTokens || 0,
                  total_tokens: usage?.totalTokens || 0
                },
                status: 200,
                finish_reason: finishReason,
                response_time: finalResponseTime,
                text_length: text?.length || 0,
              },
            },
            billedTo,
            billingMode,
          }, request)
        },
        onError: ({ error }) => {
          timeout.cleanup()
          const errorTime = Date.now() - startTime
          console.error(`[AI] Error in model ${model}:`, error)

          // 检查是否为超时错误
          const isTimeout = checkTimeoutError(error)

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
          const errorCode = isTimeout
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
          }, request)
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
      const timeout = createTimeoutController(startTime, "generateText")
      const result = await generateText({
        ...aiParams,
        abortSignal: timeout.signal,
      })
      timeout.cleanup()

      // 使用简化的计费函数计算成本
      const billingResult = calculateCost({
        template: template,
        promptTokens: result.usage?.inputTokens || 0,
        completionTokens: result.usage?.outputTokens || 0,
        callCount: 1,
        discountRate: game.discount_rate || 1.0,
      })

      // 记录使用量并根据 billing_mode 扣款
      await recordUsageAndCharge(
        template,
        tokenResult,
        game,
        result.usage,
        billingResult,
        model,
        result.finishReason,
        result.response?.id,
        // Multi-provider tracking
        originalModel,
        selectionReason
      )

      const responseTime = Date.now() - startTime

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
              billedTo,
              billingMode,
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

      const responseData = {
        id: result.response?.id || `chatcmpl-${Date.now()}`,
        object: "chat.completion",
        created: Math.floor((result.response?.timestamp?.getTime() || Date.now()) / 1000),
        model: model,
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: result.text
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

      // 记录用户操作日志 - AI非流式完成（异步，不阻塞）
      logAfterResponse({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_completion",
        details: {
          error: null,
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
            is_streaming: false,
          },
          response: {
            data: responseData,
            model: model,
            usage: responseData.usage,
            status: 200,
            choices: responseData.choices,
            response_time: responseTime,
            text_length: result.text?.length || 0,
          },
        },
        billedTo,
        billingMode,
      }, request)

      // 返回OpenAI兼容的响应格式
      return createCorsResponse(responseData, undefined, undefined, true)
    }

  } catch (error) {
    console.error("[AI] Request failed:", error)
    await captureApiError(error, "/ai/v1/chat", "POST", { gameId }, getSDKInfo(request))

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

    // 选择适当的错误码和状态码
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
              error_code: errorCode,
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