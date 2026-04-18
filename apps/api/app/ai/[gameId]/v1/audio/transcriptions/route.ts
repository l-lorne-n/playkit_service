import { type NextRequest, NextResponse } from "next/server"
import { experimental_transcribe as transcribe } from "ai"
import { createTranscriptionModel, isErrorResponse } from "@/lib/ai"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { captureApiError } from "@playkit/common/sentry"
import { getSDKInfo } from "@/lib/sdk-utils"
import {
  getTokenById,
  updateTokenLastUsed,
  getGame,
  isGameDeveloper,
} from "@playkit/db"
import { logAfterResponse, logImmediately, getBillingInfo } from "@/lib/log-utils"
import { emitPlayStatusMetric } from "@/lib/observe/emit-playstatus"
import { recordModelUsage } from "@playkit/db"
import { resolveModelWithProviderSelection } from "@playkit/db"
import { generateUUID } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { calculateCost, chargeByBillingMode } from "@/lib/billing-utils"
import { getWallet } from "@playkit/db"
import { MINIMUM_BALANCE_USD } from "@/lib/constants/billing"
import { isValidUUID, looksLikeDeveloperToken } from "@/lib/utils/uuid-validator"

// 记录转录用量和成本，并根据 billing_mode 扣款
async function recordTranscriptionUsageAndCharge(
  template: any,
  token: any,
  game: any,
  durationInSeconds: number,
  textLength: number,
  billingResult: any,
  modelName: string,
  requestId?: string,
  // Multi-provider tracking
  requestedModelName?: string,
  selectionReason?: "direct" | "weighted" | "failover"
) {
  const { totalCostUsd, snapshots } = billingResult

  // 对于转录模型，我们定义字段含义：
  // - promptTokens: 音频时长（秒）
  // - completionTokens: 转录文本token数估算（字符数 / 4）
  // - totalTokens: promptTokens + completionTokens
  const promptTokens = Math.ceil(durationInSeconds)
  const completionTokens = Math.ceil(textLength / 4)
  const totalTokens = promptTokens + completionTokens

  console.log("[TRANSCRIPTION] Recording usage and charging:", {
    durationInSeconds,
    textLength,
    totalCostUsd,
    billingMode: game.billing_mode,
    requestId,
    selectionReason,
  })

  try {
    // 1. 记录模型使用情况
    const usageRecord = await recordModelUsage({
      templateId: template.id,
      gameId: game.id,
      userId: token.user_uuid,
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

      console.log(`[TRANSCRIPTION] Charging via billing_mode: ${billingMode}`)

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
        console.log(`[TRANSCRIPTION] Charged $${totalCostUsd.toFixed(6)} from ${chargeResult.chargedUserId}, new balance: $${chargeResult.newBalance.toFixed(6)}`)
      } else {
        console.warn("[TRANSCRIPTION] Failed to charge wallet:", chargeResult.error)
      }
    }

    console.log("[TRANSCRIPTION] Usage recorded and charged successfully")
  } catch (error) {
    console.error("[TRANSCRIPTION] Failed to record usage or charge:", error)
    await captureApiError(error, "/ai/v1/audio/transcriptions", "POST", { operation: "record_usage_charge" })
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

    console.error("[TRANSCRIPTION] Invalid game ID:", gameId)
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
      console.error("[TRANSCRIPTION] Error:", ERROR_CODES.AUTH_MISSING_HEADER, getErrorMessage(ERROR_CODES.AUTH_MISSING_HEADER))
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
      console.error("[TRANSCRIPTION] Error:", ERROR_CODES.AUTH_INVALID_TOKEN, getErrorMessage(ERROR_CODES.AUTH_INVALID_TOKEN))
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
      console.error("[TRANSCRIPTION] Error:", ERROR_CODES.GAME_NOT_FOUND, getErrorMessage(ERROR_CODES.GAME_NOT_FOUND))
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.GAME_NOT_FOUND, message: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND) } },
      })
      // Note: no billing info since game doesn't exist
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

    // 解析 JSON 请求体
    requestBody = await request.json()
    const model: string = requestBody.model
    let audioData: Uint8Array | string
    const language: string | undefined = requestBody.language
    const prompt: string | undefined = requestBody.prompt
    const temperature: number | undefined = requestBody.temperature
    const providerOptions: any | undefined = requestBody.providerOptions

    // 验证音频数据
    if (requestBody.audio) {
      if (typeof requestBody.audio === 'string') {
        // Base64 字符串
        audioData = requestBody.audio
      } else if (requestBody.audio instanceof Uint8Array) {
        audioData = requestBody.audio
      } else {
        console.error("[TRANSCRIPTION] Error:", ERROR_CODES.MISSING_PARAMS, "Invalid audio data format")
        const errorLogId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Invalid audio data format" } },
        })
        return createCorsResponse(
          {
            error: {
              code: ERROR_CODES.MISSING_PARAMS,
              message: "Invalid audio data format",
              traceId: errorLogId,
            },
          },
          { status: 400 },
          undefined,
          true
        )
      }
    } else {
      console.error("[TRANSCRIPTION] Error:", ERROR_CODES.MISSING_PARAMS, "Audio data is required")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Audio data is required" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MISSING_PARAMS,
            message: "Audio data is required",
            traceId: errorLogId,
          },
        },
        { status: 400 },
        undefined,
        true
      )
    }

    if (!model) {
      console.error("[TRANSCRIPTION] Error:", ERROR_CODES.MISSING_PARAMS, "Model parameter is required")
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

    // 使用多 Provider 支持的模型解析
    const originalModel = model
    const providerSelection = await resolveModelWithProviderSelection(model)

    if (!providerSelection) {
      console.error("[TRANSCRIPTION] Error:", ERROR_CODES.MODEL_NOT_FOUND, `转录模板 '${model}' 未找到或未激活`)
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MODEL_NOT_FOUND, message: `转录模板 '${model}' 未找到或未激活` } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MODEL_NOT_FOUND,
            message: `转录模板 '${model}' 未找到或未激活`,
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

    // 验证这是转录模型模板
    if (template.model_type !== 'transcription') {
      console.error("[TRANSCRIPTION] Error:", ERROR_CODES.INVALID_ENDPOINT, "此模板未配置为转录模型")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.INVALID_ENDPOINT, message: "此模板未配置为转录模型" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.INVALID_ENDPOINT,
            message: "此模板未配置为转录模型",
            traceId: errorLogId,
          },
        },
        { status: 400 },
        undefined,
        true
      )
    }

    // 验证Token访问权限
    if (tokenResult.game_id !== null && tokenResult.game_id !== gameId) {
      console.error("[TRANSCRIPTION] Error:", ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH, getErrorMessage(ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH))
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
  console.error("[TRANSCRIPTION] Error:", ERROR_CODES.GAME_SUSPENDED, getErrorMessage(ERROR_CODES.GAME_SUSPENDED))
  // 不再记录日志，只生成一个 traceId 方便前端追踪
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
    const effectiveBillingMode = (game.billing_mode || 'player') as 'player' | 'developer'
    const walletUserId = effectiveBillingMode === 'developer' ? game.user_id : tokenResult.user_uuid

    console.log(`[TRANSCRIPTION] Checking wallet balance for billing_mode=${effectiveBillingMode}, userId=${walletUserId}`)

    const wallet = await getWallet(walletUserId)
    if (!wallet) {
      const errorCode = effectiveBillingMode === 'developer'
        ? "DEVELOPER_WALLET_NOT_FOUND"
        : ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT
      const errorMessage = effectiveBillingMode === 'developer'
        ? "开发者钱包不存在"
        : getErrorMessage(ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT)

      console.error(`[TRANSCRIPTION] Error: ${errorCode}`)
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

      console.error(`[TRANSCRIPTION] Error: ${errorCode}`)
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

      console.error(`[TRANSCRIPTION] Error: ${errorCode}, balance: ${currentBalance}`)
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

    // 创建AI SDK转录模型实例 (template.api_key already decrypted)
    const modelResult = createTranscriptionModel(template, template.api_key)

    // 检查是否返回了错误响应
    if (isErrorResponse(modelResult)) {
      return modelResult as Response
    }
    const configuredModel = modelResult

    // 准备转录参数
    const transcribeParams: any = {
      model: configuredModel,
      audio: audioData,
    }

    // 添加可选参数
    if (language) transcribeParams.language = language
    if (prompt) transcribeParams.prompt = prompt
    if (temperature !== undefined) transcribeParams.temperature = temperature
    if (providerOptions) transcribeParams.providerOptions = providerOptions

    // 执行转录
    const result = await transcribe(transcribeParams)

    // 计算实际使用量并计费
    const durationInSeconds = result.durationInSeconds || 0
    const textLength = result.text?.length || 0
    const promptTokens = Math.ceil(durationInSeconds)
    const completionTokens = Math.ceil(textLength / 4)

    // 使用简化的计费函数计算成本
    const billingResult = calculateCost({
      template: template,
      promptTokens,
      completionTokens,
      callCount: 1,
      discountRate: game.discount_rate || 1.0,
    })

    // 记录使用量并根据 billing_mode 扣款
    await recordTranscriptionUsageAndCharge(
      template,
      tokenResult,
      game,
      durationInSeconds,
      textLength,
      billingResult,
      model,
      Math.random().toString(36).substring(2, 15),
      // Multi-provider tracking
      originalModel,
      selectionReason
    )

    const responseTime = Date.now() - startTime

    // Emit PlayStatus metric (transcribe doesn't emit AI SDK spans PlayKitSpanProcessor captures)
    emitPlayStatusMetric({
      model,
      provider: template.provider,
      startTime,
      success: true,
    })

    // 记录用户操作日志（异步，不阻塞）
    logAfterResponse({
      userId: tokenResult.user_uuid,
      gameId,
      action: "audio_transcription",
      details: {
        error: null,
        token: {
          id: tokenResult.id,
          type: tokenResult.token_type,
          user_uuid: tokenResult.user_uuid,
        },
        request: {
          base_url: template.base_url,
          provider: template.provider,
          actual_model: template.corresponding_model_name,
          client_model: model,
          language: language,
          has_prompt: !!prompt,
        },
        response: {
          model: model,
          status: 200,
          response_time: responseTime,
          duration_seconds: durationInSeconds,
          text_length: textLength,
          language: result.language,
          has_segments: !!result.segments,
        },
      },
      billedTo,
      billingMode,
    }, request)

    // 返回转录结果
    const responseData: any = {
      text: result.text,
    }

    if (result.segments) {
      responseData.segments = result.segments
    }
    if (result.language) {
      responseData.language = result.language
    }
    if (result.durationInSeconds !== undefined) {
      responseData.durationInSeconds = result.durationInSeconds
    }

    return createCorsResponse(responseData, undefined, undefined, true)

  } catch (error: unknown) {
    console.error("[TRANSCRIPTION] Request failed:", error)
    await captureApiError(error, "/ai/v1/audio/transcriptions", "POST", { gameId }, getSDKInfo(request))

    // Can't reliably emit PlayStatus metric here — `model`/`template` scoped inside try block.
    // Success path already emits; transient parse/auth failures not attributable to any model.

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
          action: "audio_transcription_error",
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
              provider: template?.provider || "unknown",
              actual_model: template?.corresponding_model_name || "unknown",
              client_model: requestBody?.model || "unknown",
            },
            response: {
              error_details: error instanceof Error ? error.stack || error.message : String(error)
            },
          },
        })
        if (logId) errorLogId = logId
        console.log("[TRANSCRIPTION] Error log created")
      } catch (logError) {
        console.error("[TRANSCRIPTION] Failed to create error log:", logError)
      }
    }

    // 处理特定的AI SDK错误
    if (error && typeof error === 'object' && 'name' in error && error.name === 'AI_NoTranscriptGeneratedError') {
      return createCorsResponse(
        {
          error: {
            code: "TRANSCRIPTION_FAILED",
            message: "Failed to generate valid transcription",
            details: 'message' in error ? String(error.message) : undefined,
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
