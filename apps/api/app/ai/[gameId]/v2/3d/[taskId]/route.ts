/**
 * 3D Generation Endpoint - Query Task Status
 * GET /ai/[gameId]/v2/3d/[taskId]
 *
 * Uses modular architecture for authentication.
 */

import { type NextRequest } from "next/server"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { getGame } from "@playkit/db"
import { getActiveTemplateByModel } from "@playkit/db"
import { generateUUID } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { getSDKInfo } from "@/lib/sdk-utils"
import {
  getGenerationTask,
  updatePollTime,
  updateTaskProgress,
  updateTaskBilling,
} from "@playkit/db"
import { create3DProvider } from "@/lib/providers/3d"
import { calculateCost, chargeByBillingMode } from "@/lib/billing-utils"
import { recordModelUsage } from "@playkit/db"

// Modular imports
import { authenticateRequest } from "@/lib/ai/middleware/authenticate"
import { AIErrors } from "@/lib/ai/response/error-response"

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string; taskId: string }> }
) {
  const { gameId, taskId } = await params
  const traceId = generateUUID()

  try {
    // ========== 1. Authentication ==========
    const authResult = await authenticateRequest(request, gameId)
    if (!authResult.success) {
      return authResult.response
    }

    const { token: tokenResult, game } = authResult

    // ========== 2. Get task ==========
    const task = await getGenerationTask(taskId)
    if (!task) {
      return AIErrors.taskNotFound(traceId)
    }

    // ========== 3. Validate task ownership ==========
    if (task.game_id !== gameId) {
      return createCorsResponse(
        {
          error: {
            code: ERROR_CODES.TASK_ACCESS_DENIED,
            message: getErrorMessage(ERROR_CODES.TASK_ACCESS_DENIED),
            traceId,
          },
        },
        { status: 403 },
        request
      )
    }

    // ========== 4. Check poll rate ==========
    if (task.last_polled_at) {
      const lastPolled = new Date(task.last_polled_at)
      const elapsed = (Date.now() - lastPolled.getTime()) / 1000

      if (elapsed < task.poll_interval_seconds - 1) {
        return AIErrors.taskPollTooFast(traceId)
      }
    }

    // ========== 5. Update poll time ==========
    await updatePollTime(taskId)

    // ========== 6. Sync with provider if task is still running ==========
    if (
      (task.status === "queued" || task.status === "running") &&
      task.provider_task_id
    ) {
      try {
        const template = await getActiveTemplateByModel(task.model_name)
        if (template) {
          const apiKey = template.api_key
          if (apiKey) {
            const provider = create3DProvider(task.provider, {
              apiKey,
              baseUrl: template.base_url,
            })

            const providerStatus = await provider.getTaskStatus(task.provider_task_id)

            // Update local task status
            if (
              providerStatus.status !== task.status ||
              providerStatus.progress !== task.progress
            ) {
              await updateTaskProgress(
                taskId,
                providerStatus.status,
                providerStatus.progress,
                providerStatus.output
              )

              task.status = providerStatus.status
              task.progress = providerStatus.progress

              if (providerStatus.output) {
                task.output = providerStatus.output
              }

              // Process billing if task completed
              if (providerStatus.status === "success" && !task.billing_processed) {
                await processTaskBilling(task, template, tokenResult)
              }
            }
          }
        }
      } catch (providerError) {
        console.error(`[3D] Error polling provider status:`, providerError)
        // Don't block returning current status
      }
    }

    // ========== 7. Build response ==========
    const response: any = {
      task_id: task.id,
      status: task.status,
      progress: task.progress,
      created_at: task.created_at,
      updated_at: task.updated_at,
    }

    if (task.status === "queued" || task.status === "running") {
      response.poll_interval = task.poll_interval_seconds
    }

    if (task.status === "success" && task.output) {
      response.output = task.output
      response.completed_at = task.completed_at
    }

    if (
      task.status === "failed" ||
      task.status === "banned" ||
      task.status === "expired"
    ) {
      response.error = {
        code: task.error_code || task.status.toUpperCase(),
        message: task.error_message || `Task ${task.status}`,
      }
    }

    return createCorsResponse(response, { status: 200 }, request)
  } catch (error) {
    console.error("[3D] Unexpected error:", error)
    await captureApiError(error, "/ai/v2/3d/[taskId]", "GET", { gameId, taskId }, getSDKInfo(request))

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

/**
 * Process task billing
 */
async function processTaskBilling(task: any, template: any, tokenResult: any) {
  try {
    const game = await getGame(task.game_id)
    if (!game) return

    const billingMode = (game.billing_mode || "player") as "player" | "developer"

    // Calculate cost
    const costResult = calculateCost({
      template: template,
      promptTokens: 0,
      completionTokens: 0,
      callCount: 1,
      discountRate: game.discount_rate || 1.0,
    })
    const { totalCostUsd, snapshots } = costResult

    // Record usage
    const usageRecord = await recordModelUsage({
      templateId: template.id,
      userId: tokenResult.user_uuid,
      gameId: game.id,
      modelName: task.model_name,
      provider: task.provider,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 1,
      totalCostUsd,
      inputCostSnapshot: snapshots.inputCostUsdPerMtokSnapshot,
      outputCostSnapshot: snapshots.outputCostUsdPerMtokSnapshot,
      usdCostPerCallSnapshot: snapshots.usdCostPerCallSnapshot,
      discountRateSnapshot: snapshots.discountRateSnapshot,
    })

    // Charge based on billing_mode
    if (template.billing_enabled && totalCostUsd > 0) {
      await chargeByBillingMode(
        billingMode,
        tokenResult.user_uuid,
        game.owner_id || game.user_id,
        totalCostUsd,
        {
          gameId: game.id,
          modelUsageId: usageRecord.id,
          modelName: task.model_name,
          provider: task.provider,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 1,
          description: `3D generation: ${task.model_name}`,
        },
        game.channel_type
      )
    }

    // Update task billing info
    await updateTaskBilling(task.id, {
      costUsd: totalCostUsd,
      creditCharged: 0,
    })

    console.log(
      `[3D] Billing processed for task ${task.id}: mode=${billingMode}, usd=${totalCostUsd}`
    )
  } catch (error) {
    console.error(`[3D] Error processing billing:`, error)
    await captureApiError(error, "/ai/v2/3d/[taskId]", "billing", { taskId: task.id })
  }
}
