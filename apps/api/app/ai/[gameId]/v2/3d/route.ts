/**
 * 3D Generation Endpoint - Create Task
 * POST /ai/[gameId]/v2/3d
 *
 * Uses createAIHandler wrapper for authentication and error handling.
 */

import { type NextRequest } from "next/server"
import { createCorsResponse } from "@/lib/cors"
import { updateTokenLastUsed } from "@playkit/db"
import { getActiveTemplateByModel } from "@playkit/db"
import { generateUUID } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { getSDKInfo } from "@/lib/sdk-utils"
import { create3DTask, updateProviderTaskId, markTaskFailed } from "@playkit/db"
import { create3DProvider, TripoError } from "@/lib/providers/3d"
import { Text2ModelInput, DEFAULT_MODEL_VERSION } from "@/lib/providers/3d/types"
import { logAfterResponse, logImmediately } from "@/lib/log-utils"
import { emitPlayStatusMetric } from "@/lib/observe/emit-playstatus"

import {
  createAIHandler,
  createOptionsHandler,
  type AIHandlerContext,
} from "@/lib/ai/handler/ai-handler"

export const OPTIONS = createOptionsHandler()

export const POST = createAIHandler(
  { modelType: "3d", requireWallet: false, skipModelResolution: true },
  async (ctx: AIHandlerContext, request: NextRequest) => {
    const traceId = generateUUID()
    const { model, prompt, negative_prompt, ...options } = ctx.requestBody

    // ========== Validate required params ==========
    if (!model) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MISSING_MODEL_PARAM,
            message: getErrorMessage(ERROR_CODES.MISSING_MODEL_PARAM),
            traceId,
          },
        },
        { status: 400 },
        request
      )
    }

    if (!prompt) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.PROMPT_REQUIRED,
            message: getErrorMessage(ERROR_CODES.PROMPT_REQUIRED),
            traceId,
          },
        },
        { status: 400 },
        request
      )
    }

    if (prompt.length > 1024) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.PROMPT_TOO_LONG,
            message: getErrorMessage(ERROR_CODES.PROMPT_TOO_LONG),
            traceId,
          },
        },
        { status: 400 },
        request
      )
    }

    if (negative_prompt && negative_prompt.length > 255) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.NEGATIVE_PROMPT_TOO_LONG,
            message: getErrorMessage(ERROR_CODES.NEGATIVE_PROMPT_TOO_LONG),
            traceId,
          },
        },
        { status: 400 },
        request
      )
    }

    // ========== Get model template (custom resolution) ==========
    const template = await getActiveTemplateByModel(model)
    if (!template) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.MODEL_NOT_FOUND,
            message: getErrorMessage(ERROR_CODES.MODEL_NOT_FOUND),
            traceId,
          },
        },
        { status: 404 },
        request
      )
    }

    if (template.model_type !== "3d") {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.TRIPO_UNSUPPORTED_TYPE,
            message: "Model is not a 3D generation model.",
            traceId,
          },
        },
        { status: 400 },
        request
      )
    }

    // ========== Build Tripo input params ==========
    const tripoInput: Text2ModelInput = {
      type: "text_to_model",
      prompt,
      model_version: options.model_version || DEFAULT_MODEL_VERSION,
      negative_prompt,
      image_seed: options.image_seed,
      model_seed: options.model_seed,
      face_limit: options.face_limit,
      texture: options.texture,
      pbr: options.pbr,
      texture_seed: options.texture_seed,
      texture_quality: options.texture_quality,
      auto_size: options.auto_size,
      quad: options.quad,
      smart_low_poly: options.smart_low_poly,
      geometry_quality: options.geometry_quality,
    }

    // Remove undefined values
    Object.keys(tripoInput).forEach((key) => {
      if ((tripoInput as any)[key] === undefined) {
        delete (tripoInput as any)[key]
      }
    })

    // ========== Create local task record ==========
    const task = await create3DTask({
      gameId: ctx.game!.id,
      userId: ctx.token.user_uuid,
      tokenId: ctx.token.id,
      templateId: template.id,
      modelName: model,
      provider: template.provider,
      input: tripoInput,
    })

    console.log(`[3D] Task created: ${task.id}`)

    // ========== Call Tripo API ==========
    try {
      const apiKey = template.api_key
      if (!apiKey) {
        throw new Error("API key not configured for 3D model")
      }

      const provider = create3DProvider(template.provider, {
        apiKey,
        baseUrl: template.base_url,
      })

      const providerResult = await provider.createTask(tripoInput)
      await updateProviderTaskId(task.id, providerResult.taskId)

      console.log(`[3D] Provider task created: ${providerResult.taskId}`)

      await updateTokenLastUsed(ctx.token.id)

      const responseTime = Date.now() - ctx.startTime

      logAfterResponse({
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "3d_generation",
        details: {
          error: null,
          token: {
            id: ctx.token.id,
            type: ctx.token.id.startsWith("dev-") ? "developer" : "player",
            user_uuid: ctx.token.user_uuid,
          },
          request: {
            base_url: template.base_url,
            prompt,
            negative_prompt,
            provider: template.provider,
            actual_model: template.corresponding_model_name,
            client_model: model,
            options: tripoInput,
          },
          response: {
            task_id: task.id,
            provider_task_id: providerResult.taskId,
            status: "queued",
            response_time: responseTime,
          },
        },
        billedTo: ctx.billingInfo.billedTo,
        billingMode: ctx.billingInfo.billingMode,
      }, request)

      // 3D tasks are async — "success" here means the task was accepted by the provider.
      // This lets PlayStatus see that task-creation is working even without final results.
      emitPlayStatusMetric({
        model: template.model_name ?? model,
        provider: template.provider,
        startTime: ctx.startTime,
        success: true,
        finishReason: "task_queued",
      })

      return createCorsResponse(
        {
          task_id: task.id,
          status: "queued",
          progress: 0,
          poll_url: `/ai/${ctx.gameId}/v2/3d/${task.id}`,
          poll_interval: task.poll_interval_seconds,
          created_at: task.created_at,
        },
        { status: 201 },
        request
      )
    } catch (providerError) {
      emitPlayStatusMetric({
        model: template.model_name ?? model,
        provider: template.provider,
        startTime: ctx.startTime,
        success: false,
        errorCode: providerError instanceof TripoError ? providerError.errorCode : "TASK_CREATION_FAILED",
      })
      const errorCode =
        providerError instanceof TripoError
          ? providerError.errorCode
          : "TASK_CREATION_FAILED"
      const errorMessage =
        providerError instanceof Error ? providerError.message : "Unknown error"

      await markTaskFailed(task.id, errorCode, errorMessage)

      console.error(`[3D] Provider error:`, providerError)
      await captureApiError(providerError, "/ai/v2/3d", "POST", {
        taskId: task.id,
      }, getSDKInfo(request))

      const errorLogId = await logImmediately({
        userId: ctx.token.user_uuid,
        gameId: ctx.gameId,
        action: "3d_error",
        details: {
          error: { code: errorCode, message: errorMessage },
          token: {
            id: ctx.token.id,
            type: ctx.token.id.startsWith("dev-") ? "developer" : "player",
            user_uuid: ctx.token.user_uuid,
          },
          request: {
            base_url: template.base_url,
            prompt,
            negative_prompt,
            provider: template.provider,
            actual_model: template.corresponding_model_name,
            client_model: model,
            options: tripoInput,
          },
          task_id: task.id,
        },
        billedTo: ctx.billingInfo.billedTo,
        billingMode: ctx.billingInfo.billingMode,
      }, request)

      const finalTraceId = errorLogId || traceId

      if (providerError instanceof TripoError) {
        const httpStatus = getTripoHttpStatus(providerError.code)
        return createCorsResponse(
          {
            error: {
              code: providerError.errorCode,
              message:
                getErrorMessage(providerError.errorCode as any) ||
                providerError.message,
              traceId: finalTraceId,
            },
          },
          { status: httpStatus },
          request
        )
      }

      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.TASK_CREATION_FAILED,
            message: getErrorMessage(ERROR_CODES.TASK_CREATION_FAILED),
            traceId: finalTraceId,
          },
        },
        { status: 500 },
        request
      )
    }
  }
)

/**
 * Map Tripo error code to HTTP status
 */
function getTripoHttpStatus(code: number): number {
  switch (code) {
    case 2000:
      return 429 // Rate limit
    case 2001:
      return 404 // Task not found
    case 2002:
      return 400 // Unsupported type
    case 2008:
      return 400 // Content policy
    case 2010:
      return 402 // Insufficient credits
    case 2015:
      return 400 // Version deprecated
    case 2018:
      return 400 // Model too complex
    default:
      return 500
  }
}
