/**
 * AI Endpoint Unified Usage Recording
 *
 * Provides a single function to handle usage recording and billing
 * for all AI endpoints (chat, image, transcription, 3d).
 *
 * Responsibilities:
 * - Calculate cost using billing-utils
 * - Record model usage to database
 * - Charge wallet based on billing mode
 *
 * Decoupled from domain objects: accepts PricingInfo, BillingTarget,
 * TokenLimit instead of PlatformModelTemplate, Token, Game.
 */

import { after } from "next/server"
import { calculateBillingUsd, chargeByBillingMode, type BillingCalculationResultUsd } from "@/lib/billing-utils"
import { recordModelUsage, type ModelUsageRecord } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"
import { hasTokenBalance, chargeTokenBalance } from "@playkit/db"
import type { PricingInfo, BillingTarget, TokenLimit } from "./extract-billing-params"

export type ModelType = "chat" | "image" | "transcription" | "tts" | "3d"

/**
 * Usage data format varies by model type
 */
export interface UsageData {
  // For text/chat models
  inputTokens?: number
  outputTokens?: number
  totalTokens?: number

  // For image models
  imageCount?: number

  // For transcription models
  audioDurationMs?: number

  // For TTS models — MiniMax bills per `usage_characters`. Billed as token
  // mode where one character == one prompt token (price is USD per Mchar).
  characterCount?: number

  // For 3D models
  taskCompleted?: boolean
}

export interface UsageRecordParams {
  // Decoupled billing parameters
  pricing: PricingInfo
  billing: BillingTarget
  tokenLimit?: TokenLimit

  // Usage data
  usage: UsageData
  modelName: string
  modelType: ModelType

  // Response metadata
  finishReason?: string
  requestId?: string

  // Multi-provider tracking
  originalModel?: string
  selectionReason?: "direct" | "weighted" | "failover" | "global_last_resort" | "circuit_bypassed"

  // Failover metadata
  failoverAttempts?: number
  failedProviders?: string[]
  wasGlobalLastResort?: boolean
}

export interface UsageRecordResult {
  success: boolean
  usageRecord?: ModelUsageRecord
  billingResult?: BillingCalculationResultUsd
  chargeResult?: {
    success: boolean
    newBalance: number
    chargedUserId: string
    walletType: "unified" | "channel"
  }
  /** Token spending limit charge result */
  tokenBalanceCharged?: boolean
  /** Whether the token spending limit was exhausted (wallet may still have balance) */
  tokenLimitExhausted?: boolean
  error?: string
}

/**
 * Unified usage recording and billing function
 *
 * Handles all model types:
 * - chat/text: Uses inputTokens/outputTokens
 * - image: Uses imageCount as callCount
 * - transcription: Uses audioDurationMs (TODO: implement duration-based billing)
 * - 3d: Uses task completion as callCount
 */
export async function recordUsageAndCharge(
  params: UsageRecordParams
): Promise<UsageRecordResult> {
  const {
    pricing,
    billing,
    tokenLimit,
    usage,
    modelName,
    modelType,
    finishReason,
    requestId,
    originalModel,
    selectionReason,
  } = params

  // 1. Normalize usage data based on model type
  const { promptTokens, completionTokens, totalTokens, callCount } = normalizeUsage(
    usage,
    modelType
  )

  // Skip if no usage data
  if (!promptTokens && !completionTokens && !callCount) {
    console.log("[BILLING] No usage data available, skipping cost recording")
    return { success: true }
  }

  console.log("[BILLING] Recording usage and charging:", {
    modelType,
    promptTokens,
    completionTokens,
    totalTokens,
    callCount,
    billingTo: billing.billingTo,
    finishReason,
    requestId,
    selectionReason,
  })

  try {
    // 2. Calculate cost using primitive pricing values
    const billingResult = calculateBillingUsd({
      inputCostUsdPerMtok: pricing.inputCostUsdPerMtok,
      outputCostUsdPerMtok: pricing.outputCostUsdPerMtok,
      usdCostPerCall: pricing.usdCostPerCall,
      billingMode: pricing.billingMode,
      billingEnabled: pricing.billingEnabled,
      discountRate: billing.discountRate,
      promptTokens,
      completionTokens,
      callCount,
    })

    const { totalCostUsd, snapshots } = billingResult

    // 3. Record model usage to database
    const usageRecord = await recordModelUsage({
      templateId: pricing.templateId,
      userId: billing.playerId,
      gameId: billing.gameId,
      modelName,
      provider: pricing.provider,
      promptTokens,
      completionTokens,
      totalTokens,
      totalCostUsd,
      inputCostSnapshot: snapshots.inputCostUsdPerMtokSnapshot,
      outputCostSnapshot: snapshots.outputCostUsdPerMtokSnapshot,
      usdCostPerCallSnapshot: snapshots.usdCostPerCallSnapshot,
      discountRateSnapshot: snapshots.discountRateSnapshot,
      // Multi-provider tracking
      requestedModelName: originalModel || modelName,
      actualTemplateId: pricing.templateId,
      selectionReason: selectionReason || "direct",
      requestId: requestId || undefined,
    })

    // 4. Charge wallet based on billing target
    let chargeResult: UsageRecordResult["chargeResult"]
    let tokenBalanceCharged = false

    if (totalCostUsd > 0) {
      console.log(`[BILLING] Charging via billing_to: ${billing.billingTo}, isDeveloperContext: ${billing.isDeveloperContext}`)

      // 4.1 Check token spending limit first (applies to any token with available_balance_usd)
      if (tokenLimit) {
        const hasEnough = await hasTokenBalance(tokenLimit.tokenId, totalCostUsd)
        if (!hasEnough) {
          console.warn(`[BILLING] Token ${tokenLimit.tokenId} has insufficient balance for $${totalCostUsd.toFixed(6)}`)
          return {
            success: false,
            usageRecord,
            billingResult,
            error: `TOKEN_SPENDING_LIMIT_REACHED`,
            tokenLimitExhausted: true,
          }
        }
        console.log(`[BILLING] Token ${tokenLimit.tokenId} has sufficient balance`)
      }

      // 4.2 Charge organization/player wallet
      const result = await chargeByBillingMode(
        billing.billingTo,
        billing.playerId,
        billing.ownerId,
        totalCostUsd,
        {
          gameId: billing.gameId,
          modelUsageId: usageRecord.id,
          modelName,
          provider: pricing.provider,
          promptTokens,
          completionTokens,
          totalTokens,
        },
        billing.channelType,
        billing.isDeveloperContext
      )

      chargeResult = {
        success: result.success,
        newBalance: result.newBalance,
        chargedUserId: result.chargedUserId,
        walletType: result.walletType,
      }

      if (result.success) {
        console.log(
          `[BILLING] Charged $${totalCostUsd.toFixed(6)} from ${result.chargedUserId}, new balance: $${result.newBalance.toFixed(6)}`
        )

        // 4.3 Dual deduction — also charge token spending limit (for tokens with available_balance_usd)
        if (tokenLimit) {
          try {
            await chargeTokenBalance(tokenLimit.tokenId, totalCostUsd)
            tokenBalanceCharged = true
            console.log(`[BILLING] Also charged $${totalCostUsd.toFixed(6)} from developer token ${tokenLimit.tokenId} balance`)
          } catch (tokenChargeError) {
            // Token limit deduction failed, but wallet was already charged
            // Token limit is an additional spending cap, not critical
            console.error(`[BILLING] Failed to charge token balance (wallet already charged):`, tokenChargeError)
          }
        }
      } else {
        console.warn("[BILLING] Failed to charge wallet:", result.error)
      }
    }

    // 5. Balance Gate: post-adjust Redis + check for blocking
    try {
      const { postAdjustBalance, syncBalanceToRedis, setAiBlocked } = await import("@playkit/db/balance-gate")
      const walletUserId = billing.billingTo === "developer"
        ? billing.ownerId
        : billing.playerId

      // 5.1 Post-adjust: refund overpayment or charge additional in Redis
      if (billing.preDeductedAmount !== undefined && billing.preDeductedAmount > 0) {
        await postAdjustBalance(walletUserId, billing.preDeductedAmount, totalCostUsd)
      }

      // 5.2 Sync actual DB balance to Redis (corrects any drift)
      if (chargeResult?.newBalance !== undefined) {
        await syncBalanceToRedis(walletUserId, chargeResult.newBalance)

        // 5.3 Check if user should be blocked
        const overdraftLimit = billing.overdraftLimit ?? 10
        if (chargeResult.newBalance <= -overdraftLimit) {
          await setAiBlocked(walletUserId, true)
          console.log(`[BILLING] User ${walletUserId} balance critically low ($${chargeResult.newBalance.toFixed(6)}), AI blocked`)
        }
      }
    } catch (gateError) {
      console.error("[BILLING] Balance gate post-adjust failed (non-fatal):", gateError)
    }

    console.log("[BILLING] Usage recorded and charged successfully")

    return {
      success: true,
      usageRecord,
      billingResult,
      chargeResult,
      tokenBalanceCharged,
    }
  } catch (error) {
    console.error("[BILLING] Failed to record usage or charge:", error)
    await captureApiError(error, `/ai/${modelType}`, "POST", {
      operation: "record_usage_charge",
    })

    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

/**
 * Normalize usage data based on model type
 */
function normalizeUsage(
  usage: UsageData,
  modelType: ModelType
): {
  promptTokens: number
  completionTokens: number
  totalTokens: number
  callCount: number
} {
  switch (modelType) {
    case "chat":
      return {
        promptTokens: usage.inputTokens || 0,
        completionTokens: usage.outputTokens || 0,
        totalTokens:
          usage.totalTokens ||
          (usage.inputTokens || 0) + (usage.outputTokens || 0),
        callCount: 1,
      }

    case "image":
      return {
        promptTokens: usage.imageCount || 0,
        completionTokens: 0,
        totalTokens: usage.imageCount || 0,
        callCount: usage.imageCount || 1,
      }

    case "transcription":
      return {
        promptTokens: usage.audioDurationMs || 0,
        completionTokens: 0,
        totalTokens: usage.audioDurationMs || 0,
        callCount: 1,
      }

    case "tts":
      return {
        promptTokens: usage.characterCount || 0,
        completionTokens: 0,
        totalTokens: usage.characterCount || 0,
        callCount: 1,
      }

    case "3d":
      return {
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        callCount: usage.taskCompleted ? 1 : 0,
      }

    default:
      return {
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        callCount: 0,
      }
  }
}

/**
 * Calculate cost only (without recording or charging)
 * Useful for pre-flight cost estimation
 */
export function calculateUsageCost(
  pricing: PricingInfo,
  usage: UsageData,
  modelType: ModelType,
  discountRate: number = 1.0
): BillingCalculationResultUsd {
  const { promptTokens, completionTokens, callCount } = normalizeUsage(
    usage,
    modelType
  )

  return calculateBillingUsd({
    inputCostUsdPerMtok: pricing.inputCostUsdPerMtok,
    outputCostUsdPerMtok: pricing.outputCostUsdPerMtok,
    usdCostPerCall: pricing.usdCostPerCall,
    billingMode: pricing.billingMode,
    billingEnabled: pricing.billingEnabled,
    discountRate,
    promptTokens,
    completionTokens,
    callCount,
  })
}

/**
 * Async (fire-and-forget) version of recordUsageAndCharge
 *
 * Uses Next.js after() API to execute billing after the response is sent.
 * This removes 30-150ms from the critical path.
 */
export function recordUsageAndChargeAsync(params: UsageRecordParams): void {
  after(async () => {
    try {
      await recordUsageAndCharge(params)
    } catch (err) {
      console.error("[BILLING] Async recording failed:", err)
      await captureApiError(err, `/ai/${params.modelType}`, "POST", {
        operation: "record_usage_charge_async",
        modelName: params.modelName,
        gameId: params.billing.gameId,
      })
    }
  })
}
