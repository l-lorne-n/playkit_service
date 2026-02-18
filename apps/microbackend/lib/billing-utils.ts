/**
 * 计费工具函数 - 统一钱包计费系统
 *
 * 简化计费模式：
 * - player: 玩家付费（从玩家钱包扣 USD）
 * - developer: 开发者付费（从开发者钱包扣 USD）
 *
 * 所有费用以 USD 计价，从 unified_wallet 扣款
 */

import { extractPriceFields, chargeWallet, chargeChannelWallet, type PlatformModelTemplate, type ChargeOptions, type ChargeResult, type ChannelChargeOptions, type ChannelChargeResult } from '@playkit/db'

// ============================================
// 计费函数 - 统一钱包 (USD)
// ============================================

/**
 * V2 计费输入参数 - 使用 USD
 */
export interface BillingCalculationInputUsd {
  // 端点配置 (USD)
  inputCostUsdPerMtok: number
  outputCostUsdPerMtok: number
  usdCostPerCall: number
  billingMode: "token" | "call" | "hybrid"
  billingEnabled: boolean

  // 游戏配置
  discountRate: number

  // 使用量数据
  promptTokens: number
  completionTokens: number
  callCount?: number
}

/**
 * V2 计费结果 - 使用 USD
 */
export interface BillingCalculationResultUsd {
  // 总费用 (USD)
  totalCostUsd: number
  tokenCostUsd: number
  callCostUsd: number

  // 快照数据
  snapshots: {
    inputCostUsdPerMtokSnapshot: number
    outputCostUsdPerMtokSnapshot: number
    usdCostPerCallSnapshot: number
    discountRateSnapshot: number
  }
}

/**
 * V2 计费计算函数 - 使用 USD
 */
export function calculateBillingUsd(input: BillingCalculationInputUsd): BillingCalculationResultUsd {
  const {
    inputCostUsdPerMtok,
    outputCostUsdPerMtok,
    usdCostPerCall,
    billingMode,
    billingEnabled,
    discountRate,
    promptTokens,
    completionTokens,
    callCount = 1
  } = input

  let tokenCostUsd = 0
  let callCostUsd = 0
  let totalCostUsd = 0

  if (billingEnabled) {
    // Token 费用计算 (USD)
    if (billingMode === "token" || billingMode === "hybrid") {
      const inputCost = (promptTokens / 1000000) * inputCostUsdPerMtok
      const outputCost = (completionTokens / 1000000) * outputCostUsdPerMtok
      tokenCostUsd = (inputCost + outputCost) * discountRate

      console.log(`[BILLING-USD] Token cost: $${tokenCostUsd.toFixed(8)} (input: ${promptTokens} tokens, output: ${completionTokens} tokens)`)
    }

    // 按次费用计算 (USD)
    if (billingMode === "call" || billingMode === "hybrid") {
      callCostUsd = usdCostPerCall * callCount * discountRate

      console.log(`[BILLING-USD] Call cost: $${callCostUsd.toFixed(8)} (${callCount} calls)`)
    }

    totalCostUsd = tokenCostUsd + callCostUsd
  }

  console.log(`[BILLING-USD] Total cost: $${totalCostUsd.toFixed(8)}`)

  return {
    totalCostUsd,
    tokenCostUsd,
    callCostUsd,
    snapshots: {
      inputCostUsdPerMtokSnapshot: inputCostUsdPerMtok,
      outputCostUsdPerMtokSnapshot: outputCostUsdPerMtok,
      usdCostPerCallSnapshot: usdCostPerCall,
      discountRateSnapshot: discountRate
    }
  }
}

/**
 * 自适应计费函数（USD版本）
 */
export function calculateBillingAdaptive(input: {
  template: PlatformModelTemplate
  promptTokens: number
  completionTokens: number
  callCount?: number
  discountRate: number
}): BillingCalculationResultUsd {
  const prices = extractPriceFields(input.template)

  return calculateBillingUsd({
    inputCostUsdPerMtok: prices.inputCostUsdPerMtok,
    outputCostUsdPerMtok: prices.outputCostUsdPerMtok,
    usdCostPerCall: prices.usdCostPerCall,
    billingMode: (input.template.billing_mode as "token" | "call" | "hybrid") || "token",
    billingEnabled: input.template.billing_enabled ?? false,
    discountRate: input.discountRate,
    promptTokens: input.promptTokens,
    completionTokens: input.completionTokens,
    callCount: input.callCount
  })
}

/**
 * 简化版成本计算函数
 */
export function calculateCost(input: {
  template: PlatformModelTemplate
  promptTokens: number
  completionTokens: number
  callCount?: number
  discountRate: number
}): BillingCalculationResultUsd {
  return calculateBillingAdaptive(input)
}

/**
 * 根据 game.billing_to 和 channel_type 扣款
 */
export async function chargeByBillingMode(
  billingTo: 'player' | 'developer',
  playerId: string,
  ownerId: string,
  costUsd: number,
  options: ChargeOptions,
  channelType?: string | null,
  isDeveloperContext: boolean = false
): Promise<ChargeResult & { chargedUserId: string; walletType: 'unified' | 'channel' }> {

  if (billingTo === 'developer') {
    const result = await chargeWallet(ownerId, costUsd, {
      ...options,
      isDeveloperContext: true
    })
    return {
      ...result,
      chargedUserId: ownerId,
      walletType: 'unified'
    }
  }

  const useChannelWallet = channelType ? channelType !== 'standalone' : false

  if (useChannelWallet) {
    const gameId = options.gameId
    if (!gameId) {
      return {
        success: false,
        newBalance: 0,
        error: 'Channel wallet requires a valid gameId',
        chargedUserId: playerId,
        walletType: 'channel' as const
      }
    }

    const channelOptions: ChannelChargeOptions = {
      modelUsageId: options.modelUsageId,
      modelName: options.modelName ?? '',
      provider: options.provider ?? '',
      promptTokens: options.promptTokens ?? 0,
      completionTokens: options.completionTokens ?? 0,
      totalTokens: options.totalTokens ?? 0,
      description: options.description
    }

    const result = await chargeChannelWallet(gameId, playerId, costUsd, channelOptions)
    return {
      ...result,
      chargedUserId: playerId,
      walletType: 'channel'
    }
  } else {
    const result = await chargeWallet(playerId, costUsd, {
      ...options,
      useExclusiveFirst: true,
      isDeveloperContext
    })
    return {
      ...result,
      chargedUserId: playerId,
      walletType: 'unified'
    }
  }
}
