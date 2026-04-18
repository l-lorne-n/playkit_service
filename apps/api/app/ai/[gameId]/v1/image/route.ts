import { type NextRequest, NextResponse } from "next/server"
import { generateImage } from "ai"
import { createImageModel, isErrorResponse } from "@/lib/ai"
import { buildImagePrompt } from "@/lib/ai/types"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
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
import { moderateText } from "@/lib/moderation"
import { validateImageSize, getSizeValidationConfig } from "@/lib/image-size-validator"
import { MINIMUM_BALANCE_USD } from "@/lib/constants/billing"
import { isValidUUID, looksLikeDeveloperToken } from "@/lib/utils/uuid-validator"
import { captureApiError } from "@playkit/common/sentry"
import { getSDKInfo } from "@/lib/sdk-utils"

// 记录图像生成用量和成本，并根据 billing_mode 扣款
async function recordImageUsageAndCharge(
  template: any,
  token: any,
  game: any,
  modelName: string,
  imageCount: number,
  billingResult: any,
  requestId?: string,
  // Multi-provider tracking
  requestedModelName?: string,
  selectionReason?: "direct" | "weighted" | "failover"
) {
  const { totalCostUsd, snapshots } = billingResult

  console.log("[IMAGE] Recording image usage and charging:", {
    imageCount,
    totalCostUsd,
    billingMode: game.billing_mode,
    requestId,
    selectionReason,
  })

  try {
    // 对于图像模型，我们重新定义字段含义：
    // - promptTokens: 图像生成的数量
    // - completionTokens: 0 (图像模型不产生token)
    // - totalTokens: 图像数量
    const usageRecord = await recordModelUsage({
      templateId: template.id,
      userId: token.user_uuid,
      gameId: game.id,
      modelName: modelName,
      provider: template.provider,
      promptTokens: imageCount, // 重新定义为图像数量
      completionTokens: 0,
      totalTokens: imageCount,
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

    // 根据 billing_mode 扣款
    if (totalCostUsd > 0) {
      const billingMode = (game.billing_mode || 'player') as 'player' | 'developer'

      console.log(`[IMAGE] Charging via billing_mode: ${billingMode}`)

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
          promptTokens: imageCount,
          completionTokens: 0,
          totalTokens: imageCount,
        },
        game.channel_type    // 渠道类型：standalone 使用 unified_wallet，其他使用 channel_wallet
      )

      if (chargeResult.success) {
        console.log(`[IMAGE] Charged $${totalCostUsd.toFixed(6)} from ${chargeResult.chargedUserId}, new balance: $${chargeResult.newBalance.toFixed(6)}`)
      } else {
        console.warn("[IMAGE] Failed to charge wallet:", chargeResult.error)
      }
    }

    console.log("[IMAGE] Usage recorded and charged successfully")
  } catch (error) {
    console.error("[IMAGE] Failed to record usage or charge:", error)
    await captureApiError(error, "/ai/v1/image", "POST", { operation: "record_usage_charge" })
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

    console.error("[AI Image] Invalid game ID:", gameId)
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
      console.error("[AI Image] Error:", ERROR_CODES.AUTH_MISSING_HEADER, getErrorMessage(ERROR_CODES.AUTH_MISSING_HEADER))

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
      console.error("[AI Image] Error:", ERROR_CODES.AUTH_INVALID_TOKEN, getErrorMessage(ERROR_CODES.AUTH_INVALID_TOKEN))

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
      console.error("[AI Image] Error:", ERROR_CODES.GAME_NOT_FOUND, getErrorMessage(ERROR_CODES.GAME_NOT_FOUND))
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

    // 解析请求体
    requestBody = await request.json()
    const {
      model,
      prompt,
      images,        // 新增: 输入图片数组 (img2img)
      mask,          // 新增: 蒙版图片 (inpainting)
      n = 1,
      size,
      seed,
      providerOptions
    } = requestBody

    if (!model) {
      console.error("[AI Image] Error:", ERROR_CODES.MISSING_PARAMS, "Model parameter is required")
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

    // 验证: prompt 或 images 至少需要一个
    const hasImages = images && Array.isArray(images) && images.length > 0
    if (!prompt && !hasImages) {
      console.error("[AI Image] Error:", ERROR_CODES.MISSING_PARAMS, "Either prompt or images parameter is required")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Either prompt or images parameter is required" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MISSING_PARAMS,
            message: "Either prompt or images parameter is required",
            traceId: errorLogId,
          },
        },
        { status: 400 },
      undefined,
      true
      )
    }

    // 验证 images 数组格式（如果提供）
    if (images && !Array.isArray(images)) {
      console.error("[AI Image] Error:", ERROR_CODES.MISSING_PARAMS, "Images parameter must be an array")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Images parameter must be an array" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MISSING_PARAMS,
            message: "Images parameter must be an array",
            traceId: errorLogId,
          },
        },
        { status: 400 },
      undefined,
      true
      )
    }

    // 验证 mask 只能与 images 一起使用
    if (mask && !hasImages) {
      console.error("[AI Image] Error:", ERROR_CODES.MISSING_PARAMS, "Mask parameter requires images parameter")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Mask parameter requires images parameter" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MISSING_PARAMS,
            message: "Mask parameter requires images parameter",
            traceId: errorLogId,
          },
        },
        { status: 400 },
      undefined,
      true
      )
    }

    // 验证图像数量限制
    if (n < 1 || n > 10) {
      console.error("[AI Image] Error:", ERROR_CODES.MISSING_PARAMS, "Number of images (n) must be between 1 and 10")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Number of images (n) must be between 1 and 10" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MISSING_PARAMS,
            message: "Number of images (n) must be between 1 and 10",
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
      console.error("[AI Image] Error:", ERROR_CODES.MODEL_NOT_FOUND, `Image model '${model}' not found or not active`)
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.MODEL_NOT_FOUND, message: `Image model '${model}' not found or not active` } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MODEL_NOT_FOUND,
            message: `Image model '${model}' not found or not active`,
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

    // 验证这是图像模型模板
    if (template.model_type !== 'image') {
      console.error("[AI Image] Error:", ERROR_CODES.INVALID_ENDPOINT, "This template is not configured for image generation")
      const errorLogId = await logImmediately({
        userId: tokenResult.user_uuid,
        gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.INVALID_ENDPOINT, message: "This template is not configured for image generation" } },
      })
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.INVALID_ENDPOINT,
            message: "This template is not configured for image generation",
            traceId: errorLogId,
          },
        },
        { status: 400 },
      undefined,
      true
      )
    }

    // 验证模板是否激活
    if (!template.is_active) {
      console.error("[AI Image] Error:", ERROR_CODES.MODEL_NOT_AVAILABLE, "Model is not currently active")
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

    // 验证图像输入能力
    // 从 group 读取图像输入能力配置（模型级别设置）
    const supportsImageInput = group?.supports_image_input ?? false
    const maxInputImages = group?.max_input_images

    if (hasImages) {
      // 检查模型是否支持图像输入
      if (!supportsImageInput) {
        console.error("[AI Image] Error:", ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED, `Model '${model}' does not support image input`)
        const errorLogId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: { error: { code: ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED, message: getErrorMessage(ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED) } },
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

      // 检查图像数量限制
      if (maxInputImages && images.length > maxInputImages) {
        const errorMessage = `Too many input images. This model supports up to ${maxInputImages} image(s).提供的输入图像过多，此模型最多支持 ${maxInputImages} 张图像。`
        console.error("[AI Image] Error:", ERROR_CODES.TOO_MANY_INPUT_IMAGES, errorMessage)
        const errorLogId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: { error: { code: ERROR_CODES.TOO_MANY_INPUT_IMAGES, message: errorMessage, maxAllowed: maxInputImages, provided: images.length } },
        })
        return createCorsResponse(
          {
            error: {
              code: ERROR_CODES.TOO_MANY_INPUT_IMAGES,
              message: errorMessage,
              traceId: errorLogId,
            },
          },
          { status: 400 },
          undefined,
          true
        )
      }
    }

    // 验证Token访问权限
    if (tokenResult.game_id !== null && tokenResult.game_id !== gameId) {
      console.error("[AI Image] Error:", ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH, getErrorMessage(ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH))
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
  console.error("[AI Image] Error:", ERROR_CODES.GAME_SUSPENDED, getErrorMessage(ERROR_CODES.GAME_SUSPENDED))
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

    console.log(`[IMAGE] Checking wallet balance for billing_mode=${effectiveBillingMode}, userId=${walletUserId}`)

    const wallet = await getWallet(walletUserId)
    if (!wallet) {
      const errorCode = effectiveBillingMode === 'developer'
        ? "DEVELOPER_WALLET_NOT_FOUND"
        : ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT
      const errorMessage = effectiveBillingMode === 'developer'
        ? "开发者钱包不存在"
        : getErrorMessage(ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT)

      console.error(`[AI Image] Error: ${errorCode}`)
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

      console.error(`[AI Image] Error: ${errorCode}`)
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

      console.error(`[AI Image] Error: ${errorCode}, balance: ${currentBalance}`)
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

    // 输入内容审核
    let inputModeration: { flagged: boolean; category_scores: any } | null = null
    if (game.enable_input_moderation) {
      try {
        const moderationResult = await moderateText(prompt)
        inputModeration = {
          flagged: moderationResult.results[0]?.flagged || false,
          category_scores: moderationResult.results[0]?.category_scores
        }

        if (inputModeration.flagged && game.input_moderation_strategy === 'error') {
          console.error("[AI Image] Input moderation flagged:", inputModeration.category_scores)
          const errorLogId = await logImmediately({
            userId: tokenResult.user_uuid,
            gameId,
            action: "ai_moderation_blocked",
            details: {
              error: { code: ERROR_CODES.MODERATION_FLAGGED, message: getErrorMessage(ERROR_CODES.MODERATION_FLAGGED) },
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
      } catch (e) {
        console.error('[AI Image] Input moderation failed:', e)
        // 审核服务失败时放行，只记录日志
      }
    }

    // 验证图像尺寸参数并获取转换后的 aspectRatio
    let convertedAspectRatio: string | undefined
    if (template.model_type === 'image' && size) {
      const sizeConfig = getSizeValidationConfig(template)
      const validationResult = validateImageSize(size, sizeConfig)

      if (!validationResult.valid) {
        console.error("[AI Image] Error:", validationResult.error?.code, validationResult.error?.message)
        const errorLogId = await logImmediately({
          userId: tokenResult.user_uuid,
          gameId,
          action: "ai_error",
          details: { error: validationResult.error },
        })
        return createCorsResponse(
          {
            error: {
              ...validationResult.error,
              traceId: errorLogId,
            },
          },
          { status: 400 },
      undefined,
      true
        )
      }

      // 获取转换后的 aspectRatio（用于 'aspectRatio' 模式）
      if (validationResult.convertedAspectRatio) {
        convertedAspectRatio = validationResult.convertedAspectRatio
      }
    }

    // 解密API密钥（getActiveTemplateByModel已经解密）
    const decryptedApiKey = template.api_key

    // 创建AI SDK图像模型实例
    const modelResult = createImageModel(template, decryptedApiKey)

    // 检查是否返回了错误响应
    if (isErrorResponse(modelResult)) {
      return modelResult as Response
    }
    const configuredModel = modelResult

    // 构建 prompt - 支持文本模式和图片输入模式
    const finalPrompt = buildImagePrompt(prompt, images, mask)

    // 准备AI SDK参数
    const imageParams: any = {
      model: configuredModel,
      prompt: finalPrompt,
      n: n,
      quality:"medium"
    }

    // 添加可选参数
    if (size) imageParams.size = size
    if (convertedAspectRatio) imageParams.aspectRatio = convertedAspectRatio
    if (seed !== undefined) imageParams.seed = seed
    if (providerOptions) imageParams.providerOptions = providerOptions

    // 生成图像
    const result = await generateImage(imageParams)

    // Emit PlayStatus metric (image doesn't emit AI SDK spans PlayKitSpanProcessor captures)
    emitPlayStatusMetric({
      model,
      provider: template.provider,
      startTime,
      success: true,
    })

    // 使用简化的计费函数计算成本
    const billingResult = calculateCost({
      template: template,
      promptTokens: 0, // 图像模型不使用 token 计费
      completionTokens: 0,
      callCount: result.images.length, // 实际生成的图像数量
      discountRate: game.discount_rate || 1.0,
    })

    // 记录使用量并根据 billing_mode 扣款
    await recordImageUsageAndCharge(
      template,
      tokenResult,
      game,
      model,
      result.images.length,
      billingResult,
      Math.random().toString(36).substring(2, 15),
      // Multi-provider tracking
      originalModel,
      selectionReason
    )

    const responseTime = Date.now() - startTime
    
    // 构建响应数据
    const responseData: any = {
      created: Math.floor(Date.now() / 1000),
      data: result.images.map((image) => ({
        b64_json: image.base64,
        // revised_prompt: result.providerMetadata?.openai?.images?.[index]?.revisedPrompt || null,
      }))
    }

    // 添加审核信息（如果有且策略为flag）
    if (inputModeration) {
      responseData.moderation = {
        input: inputModeration
      }
    }

    // 记录用户操作日志（异步，不阻塞）
    logAfterResponse({
      userId: tokenResult.user_uuid,
      gameId,
      action: "image_generation",
      details: {
        error: null,
        token: {
          id: tokenResult.id,
          type: tokenResult.token_type,
          user_uuid: tokenResult.user_uuid,
        },
        request: {
          base_url: template.base_url,
          prompt: prompt,
          provider: template.provider,
          actual_model: template.corresponding_model_name,
          client_model: model,
          image_count: n,
          size: size,
          seed: seed,
          has_input_images: hasImages,
          input_image_count: hasImages ? images.length : 0,
          has_mask: !!mask,
        },
        response: {
          data: responseData,
          model: model,
          status: 200,
          response_time: responseTime,
          images_generated: result.images.length,
        },
      },
      billedTo,
      billingMode,
    }, request)

    // 返回OpenAI兼容的响应格式
    return createCorsResponse(responseData, undefined, undefined, true)

  } catch (error) {
    console.error("[IMAGE] Request failed:", error)
    await captureApiError(error, "/ai/v1/image", "POST", { gameId }, getSDKInfo(request))

    // Can't reliably emit PlayStatus metric here — `model`/`template` scoped inside try block.
    // Success path already emits.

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
          action: "image_error",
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
              prompt: requestBody?.prompt || null,
              provider: "unknown",
              actual_model: "unknown",
              client_model: requestBody?.model || "unknown",
              image_count: requestBody?.n || 1,
            },
            response: {
              error_details: error instanceof Error ? error.stack || error.message : String(error)
            },
          },
        })
        if (logId) errorLogId = logId
        console.log("[IMAGE] Error log created")
      } catch (logError) {
        console.error("[IMAGE] Failed to create error log:", logError)
      }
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