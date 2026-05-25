/**
 * Image Core Handler
 *
 * Shared implementation for image generation endpoints:
 * - /ai/[gameId]/v2/image (game-scoped, raw=false default)
 * - /ai/v2/images/generations (direct API, raw=true default)
 *
 * Handles text-to-image, img2img, inpainting, size validation,
 * failover, moderation, background removal, and response formatting.
 */

import { type NextRequest } from "next/server"
import { generateImage, generateText } from "ai"
import { createImageModel, createChatModel, isErrorResponse } from "@/lib/ai"
import { buildImagePrompt } from "@/lib/ai/types"
import { createCorsResponse } from "@/lib/cors"
import { logAfterResponse, logImmediately } from "@/lib/log-utils"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { moderateText } from "@/lib/moderation"
import { removeBackground } from "@/lib/rembg"
import { validateImageSize, getSizeValidationConfig, fixImageSize, type SizeFixResult } from "@/lib/image-size-validator"
import { generateUUID } from "@playkit/db"

import type { AIHandlerContext } from "./ai-handler"
import { validateWallet } from "@/lib/ai/middleware/validate-wallet"
import { resolveModel } from "@/lib/ai/middleware/resolve-model"
import { AIErrors } from "@/lib/ai/response/error-response"
import { recordUsageAndCharge } from "@/lib/ai/billing/record-usage"
import { extractPricing, extractBilling, extractTokenLimit } from "@/lib/ai/billing/extract-billing-params"
import { formatOpenAIImageResponse } from "@/lib/ai/response/openai-format"
import { emitPlayStatusMetric } from "@/lib/observe/emit-playstatus"

import {
  executeWithFailoverWrapper,
  type FailoverContext,
} from "./failover-wrapper"
import type { PlatformModelTemplate } from "@playkit/db"

// ============================================================
// Configuration
// ============================================================

export interface ImageCoreConfig {
  /** Default value for raw parameter (OpenAI format vs PlayKit format) */
  defaultRaw: boolean
}

// ============================================================
// Main handler
// ============================================================

export async function handleImageRequest(
  ctx: AIHandlerContext,
  request: NextRequest,
  config: ImageCoreConfig,
): Promise<Response> {
  const requestId = generateUUID()

  const {
    model,
    prompt,
    images,
    mask,
    n = 1,
    size,
    seed,
    providerOptions,
    transparent = false,
    fix_request: fixRequest = true,
    raw = config.defaultRaw,
    background,
    quality,
    output_format: outputFormat,
    output_compression: outputCompression,
    moderation: moderationLevel,
    style,
    // Forward-compat: optional catalog variant id (voice clone, fine-tune,
    // LoRA, persona). Threaded into resolveModel() but a no-op today.
    variant: variantId,
  } = ctx.requestBody

  // Map OpenAI `background` parameter to internal `transparent` boolean
  // If user passed the PlayKit `transparent` boolean directly, that takes priority
  const useTransparent = transparent !== undefined && transparent !== false
    ? transparent
    : background === "transparent"

  // ========== Validate required params ==========
  if (!model) {
    const traceId = await logImmediately({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "ai_error",
      details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Model parameter is required" } },
    }, request)
    return AIErrors.missingParams("Model parameter is required", traceId || undefined)
  }

  const hasImages = images && Array.isArray(images) && images.length > 0
  if (!prompt && !hasImages) {
    const traceId = await logImmediately({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "ai_error",
      details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Either prompt or images parameter is required" } },
    }, request)
    return AIErrors.missingParams("Either prompt or images parameter is required", traceId || undefined)
  }

  if (images && !Array.isArray(images)) {
    const traceId = await logImmediately({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "ai_error",
      details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Images parameter must be an array" } },
    }, request)
    return AIErrors.missingParams("Images parameter must be an array", traceId || undefined)
  }

  if (mask && !hasImages) {
    const traceId = await logImmediately({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "ai_error",
      details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Mask parameter requires images parameter" } },
    }, request)
    return AIErrors.missingParams("Mask parameter requires images parameter", traceId || undefined)
  }

  if (n < 1 || n > 10) {
    const traceId = await logImmediately({
      userId: ctx.token.user_uuid,
      gameId: ctx.gameId,
      action: "ai_error",
      details: { error: { code: ERROR_CODES.MISSING_PARAMS, message: "Number of images (n) must be between 1 and 10" } },
    }, request)
    return AIErrors.missingParams("Number of images (n) must be between 1 and 10", traceId || undefined)
  }

  // ========== Resolve model ==========
  const modelResult = await resolveModel(
    model,
    ctx.game?.id || null,
    ctx.token.user_uuid,
    "image",
    [],
    typeof variantId === "string" ? variantId : undefined,
  )
  if (!modelResult.success) {
    return modelResult.response
  }

  ctx.originalModel = modelResult.originalModel

  // Validate image input capability
  const supportsImageInput = modelResult.group?.supports_image_input ?? false
  const maxInputImages = modelResult.group?.max_input_images

  if (hasImages) {
    if (!supportsImageInput) {
      const traceId = await logImmediately({
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED, message: getErrorMessage(ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED) } },
      }, request)
      return AIErrors.imageInputNotSupported(traceId || undefined)
    }

    if (maxInputImages && images.length > maxInputImages) {
      const traceId = await logImmediately({
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "ai_error",
        details: { error: { code: ERROR_CODES.TOO_MANY_INPUT_IMAGES, message: getErrorMessage(ERROR_CODES.TOO_MANY_INPUT_IMAGES), maxAllowed: maxInputImages, provided: images.length } },
      }, request)
      return AIErrors.tooManyInputImages(maxInputImages, images.length, traceId || undefined)
    }
  }

  // ========== Validate wallet ==========
  const walletResult = await validateWallet(ctx.game, ctx.token)
  if (!walletResult.success) {
    return walletResult.response
  }

  // ========== Input moderation (only when game has moderation enabled) ==========
  let inputModeration: { flagged: boolean; category_scores: any } | null = null
  if (ctx.game?.enable_input_moderation && prompt) {
    try {
      const moderationResult = await moderateText(prompt)
      inputModeration = {
        flagged: moderationResult.results[0]?.flagged || false,
        category_scores: moderationResult.results[0]?.category_scores || {},
      }

      if (inputModeration.flagged && ctx.game.input_moderation_strategy === "error") {
        const traceId = await logImmediately({
          userId: ctx.token.user_uuid,
          gameId: ctx.gameId,
          action: "ai_moderation_blocked",
          details: { error: { code: ERROR_CODES.MODERATION_FLAGGED, message: getErrorMessage(ERROR_CODES.MODERATION_FLAGGED) }, moderation: { input: inputModeration } },
        }, request)
        return AIErrors.moderationFlagged({ input: inputModeration }, traceId || undefined)
      }
    } catch (moderationError) {
      console.error("[AI Image] Input moderation failed:", moderationError)
    }
  }

  // ========== Build prompt ==========
  const finalPrompt = buildImagePrompt(prompt, images, mask)

  // ========== Validate/fix image size ==========
  let effectiveSize = size as string | undefined
  let convertedAspectRatio: string | undefined
  let sizeFixApplied: SizeFixResult | undefined

  if (size && size !== "auto") {
    const sizeConfigSource = modelResult.group || modelResult.template
    const sizeConfig = getSizeValidationConfig(sizeConfigSource)
    const validationResult = validateImageSize(size, sizeConfig)

    if (!validationResult.valid) {
      if (fixRequest) {
        const fixResult = fixImageSize(size, sizeConfig)
        effectiveSize = fixResult.fixedSize
        convertedAspectRatio = fixResult.convertedAspectRatio
        sizeFixApplied = fixResult
        console.log(`[IMAGE] Size auto-fixed: ${fixResult.fixDescription} | Model: ${model}`, { requestId })
      } else {
        return AIErrors.missingParams(validationResult.error?.message || "Invalid image size")
      }
    } else {
      if (validationResult.convertedAspectRatio) {
        convertedAspectRatio = validationResult.convertedAspectRatio
      }
    }
  }

  // ========== Build merged providerOptions ==========
  const mergedProviderOptions = { ...providerOptions }
  if (outputFormat) mergedProviderOptions.outputFormat = outputFormat
  if (outputCompression !== undefined) mergedProviderOptions.outputCompression = outputCompression
  if (moderationLevel) mergedProviderOptions.moderation = moderationLevel
  if (style) mergedProviderOptions.style = style

  // ========== Execute with failover ==========
  const failoverCtx: FailoverContext = {
    gameId: ctx.gameId,
    userId: ctx.token.user_uuid,
    requestId,
    startTime: ctx.startTime,
    modelType: "image",
    originalModel: model,
    billingInfo: ctx.billingInfo,
    requestBody: ctx.requestBody,
  }

  const executeImageGeneration = async (template: PlatformModelTemplate, abortSignal?: AbortSignal) => {
    const isMultimodalTextModel = template.is_multimodal_text_model ?? false

    if (isMultimodalTextModel) {
      console.log("[IMAGE] Using multimodal text model (generateText) for image generation")

      const textModel = createChatModel(template, template.api_key || "")
      if (isErrorResponse(textModel)) {
        throw new Error("Failed to configure text model")
      }

      const contentParts: any[] = []
      if (prompt) {
        contentParts.push({ type: 'text', text: prompt })
      }
      if (images && images.length > 0) {
        for (const img of images) {
          contentParts.push({ type: 'image', image: img })
        }
      }

      const textResult = await generateText({
        model: textModel,
        messages: [{ role: 'user' as const, content: contentParts }],
        experimental_telemetry: {
          isEnabled: true,
          functionId: `image/${model}`,
          metadata: { gameId: ctx.gameId, userId: ctx.token.user_uuid },
        },
      })

      const imageFiles = (textResult.files || []).filter(
        (file: { mediaType: string }) => file.mediaType.startsWith('image/')
      )

      if (imageFiles.length === 0) {
        console.error("[IMAGE] Multimodal text model returned no images")
        throw new Error("Model returned no images")
      }

      const generatedImages = imageFiles.map((file: any) => {
        let base64: string | undefined = file.base64
        if (!base64 && file.uint8Array) {
          const binary = String.fromCharCode(...Array.from(file.uint8Array as Uint8Array))
          base64 = btoa(binary)
        }
        return { base64: base64 || '' }
      })

      console.log("[IMAGE] Multimodal text model generated", generatedImages.length, "images")

      return {
        images: generatedImages,
        _tokenUsage: {
          inputTokens: textResult.usage?.totalTokens || 0,
          outputTokens: 0,
        }
      }
    }

    // Traditional image model: use generateImage API
    const configuredModel = createImageModel(template, template.api_key || "")
    if (isErrorResponse(configuredModel)) {
      throw new Error("Failed to configure model")
    }

    const imageParams: any = {
      model: configuredModel,
      prompt: finalPrompt,
      n: n,
      quality: quality && quality !== "auto" ? quality : "medium",
    }

    if (effectiveSize) imageParams.size = effectiveSize
    if (convertedAspectRatio) imageParams.aspectRatio = convertedAspectRatio
    if (seed !== undefined) imageParams.seed = seed
    if (Object.keys(mergedProviderOptions).length > 0) {
      imageParams.providerOptions = mergedProviderOptions
    }

    return await generateImage(imageParams)
  }

  const failoverResult = await executeWithFailoverWrapper(
    failoverCtx,
    modelResult,
    executeImageGeneration,
    {
      maxAttempts: 3,
      delayMs: 1000,
      enableCircuitBreaker: true,
      enableGlobalLastResort: true,
    }
  )

  if (!failoverResult.success) {
    emitPlayStatusMetric({
      model,
      provider: ctx.template?.provider ?? "unknown",
      startTime: ctx.startTime,
      success: false,
      errorCode: "provider_error",
    })
    return failoverResult.response
  }

  const result = failoverResult.result
  ctx.template = failoverResult.template
  ctx.selectionReason = failoverResult.selectionReason

  // ========== Record usage and charge ==========
  await recordUsageAndCharge({
    pricing: extractPricing(ctx.template!),
    billing: extractBilling(ctx.game, ctx.token),
    tokenLimit: extractTokenLimit(ctx.token),
    usage: { imageCount: result.images.length },
    modelName: model,
    modelType: "image",
    requestId,
    originalModel: ctx.originalModel,
    selectionReason: ctx.selectionReason,
    failoverAttempts: failoverResult.failedAttempts.length > 0 ? failoverResult.attemptCount : undefined,
    failedProviders: failoverResult.failedAttempts.length > 0 ? failoverResult.failedAttempts.map((a) => a.provider) : undefined,
    wasGlobalLastResort: ctx.selectionReason === "global_last_resort",
  })

  // ========== Build response ==========
  const responseTime = Date.now() - ctx.startTime

  let processedImages: Array<{ b64_json: string; b64_json_original?: string; transparent_success?: boolean }>

  if (useTransparent) {
    processedImages = await Promise.all(
      result.images.map(async (image: { base64: string }) => {
        try {
          const rembgResult = await removeBackground(image.base64)
          return {
            b64_json: rembgResult.imageBase64,
            b64_json_original: image.base64,
            transparent_success: true,
          }
        } catch (rembgError) {
          console.error("[AI Image] Background removal failed:", rembgError)
          return {
            b64_json: image.base64,
            b64_json_original: image.base64,
            transparent_success: false,
          }
        }
      })
    )
  } else {
    processedImages = result.images.map((image: { base64: string }) => ({
      b64_json: image.base64,
    }))
  }

  // Emit PlayStatus metric (image doesn't go through AI SDK spans PlayKitSpanProcessor captures)
  emitPlayStatusMetric({
    model,
    provider: ctx.template!.provider,
    startTime: ctx.startTime,
    success: true,
    inputTokens: (result as any)._tokenUsage?.inputTokens,
    outputTokens: (result as any)._tokenUsage?.outputTokens,
  })

  // Log after response
  logAfterResponse({
    userId: ctx.token.user_uuid,
    gameId: ctx.gameId,
    action: "image_generation",
    details: {
      error: null,
      token: { id: ctx.token.id, type: ctx.token.token_type, user_uuid: ctx.token.user_uuid },
      request: {
        base_url: ctx.template!.base_url,
        prompt,
        provider: ctx.template!.provider,
        actual_model: ctx.template!.corresponding_model_name,
        client_model: model,
        image_count: n,
        size,
        effective_size: effectiveSize,
        size_fix_applied: !!sizeFixApplied,
        fix_request: fixRequest,
        seed,
        has_input_images: hasImages,
        input_image_count: hasImages ? images.length : 0,
        has_mask: !!mask,
        transparent: useTransparent,
        background,
        quality,
        output_format: outputFormat,
      },
      response: {
        model,
        status: 200,
        response_time: responseTime,
        images_generated: result.images.length,
      },
      failover: {
        attemptCount: failoverResult.attemptCount,
        failedAttempts: failoverResult.failedAttempts.length,
        selectionReason: failoverResult.selectionReason,
      },
    },
    billedTo: ctx.billingInfo.billedTo,
    billingMode: ctx.billingInfo.billingMode,
  }, request)

  // Return OpenAI-compatible format
  if (raw) {
    const effectiveBackground = useTransparent ? "transparent" : (background && background !== "auto" ? background : undefined)
    return createCorsResponse(
      formatOpenAIImageResponse(processedImages, {
        background: effectiveBackground,
        outputFormat,
        size: effectiveSize || size,
        quality: quality && quality !== "auto" ? quality : undefined,
        usage: (result as any)._tokenUsage ? {
          inputTokens: (result as any)._tokenUsage.inputTokens,
          outputTokens: (result as any)._tokenUsage.outputTokens,
          totalTokens: ((result as any)._tokenUsage.inputTokens || 0) + ((result as any)._tokenUsage.outputTokens || 0),
        } : undefined,
      }),
      { status: 200 },
      undefined,
      true,
    )
  }

  // Return PlayKit format
  const responseData: any = {
    created: Math.floor(Date.now() / 1000),
    data: processedImages,
  }

  if (inputModeration) {
    responseData.moderation = { input: inputModeration }
  }

  if (sizeFixApplied) {
    responseData.size_fixed = {
      original: sizeFixApplied.originalSize,
      fixed: sizeFixApplied.fixedSize,
      description: sizeFixApplied.fixDescription,
    }
  }

  return createCorsResponse(responseData, { status: 200 }, undefined, true)
}
