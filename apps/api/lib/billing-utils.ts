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
  inputCostUsdPerMtok: number   // 每百万输入token的USD成本
  outputCostUsdPerMtok: number  // 每百万输出token的USD成本
  usdCostPerCall: number        // 每次调用的USD成本
  billingMode: "token" | "call" | "hybrid"
  billingEnabled: boolean

  // 游戏配置
  discountRate: number          // 折扣率 (0-1)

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
 *
 * 统一钱包版本，所有费用以 USD 计价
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
 * 直接使用 USD 字段
 */
export function calculateBillingAdaptive(input: {
  template: PlatformModelTemplate
  promptTokens: number
  completionTokens: number
  callCount?: number
  discountRate: number
}): BillingCalculationResultUsd {
  // 提取 USD 价格
  const prices = extractPriceFields(input.template)

  // 使用 USD 计费逻辑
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
 * 生成计费日志
 */
export function generateBillingLogUsd(
  result: BillingCalculationResultUsd,
  context: {
    username: string
    gameId: string
    endpointName: string
    billingMode: string
    callCount?: number
  }
): string {
  const { username, gameId, endpointName, billingMode, callCount = 1 } = context
  const { totalCostUsd, tokenCostUsd, callCostUsd } = result

  let logMessage = `[BILLING-USD] User: ${username}, Game: ${gameId}, Endpoint: ${endpointName}\n`
  logMessage += `- Mode: ${billingMode}, Calls: ${callCount}\n`
  logMessage += `- Total: $${totalCostUsd.toFixed(8)}`

  if (tokenCostUsd > 0 && callCostUsd > 0) {
    logMessage += ` (Token: $${tokenCostUsd.toFixed(8)} + Call: $${callCostUsd.toFixed(8)})`
  } else if (tokenCostUsd > 0) {
    logMessage += ` (Token only)`
  } else if (callCostUsd > 0) {
    logMessage += ` (Call only)`
  }

  return logMessage
}

// ============================================
// 简化计费系统 - V3
// ============================================

/**
 * 简化版成本计算函数
 * 只计算 USD 成本，不涉及扣款逻辑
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
 * 判断渠道类型是否为非standalone（需要使用channel wallet）
 */
function isNonStandaloneChannel(channelType: string | null | undefined): boolean {
  if (!channelType) return false
  // standalone 是唯一使用 unified_wallet 的渠道
  // 其他所有渠道（steam_*, ios, android, epic 等）使用 channel_wallet
  return channelType !== 'standalone'
}

/**
 * 根据 game.billing_to 和 channel_type 扣款
 *
 * @param billingTo - 谁付费: 'player' = 玩家付费, 'developer' = 开发者付费
 * @param playerId - 玩家用户ID
 * @param ownerId - 游戏所有者ID (game.owner_id): 可以是 org_xxx (组织) 或 user_xxx (个人开发者)
 * @param costUsd - 需要扣除的金额 (USD)
 * @param options - 扣款选项 (gameId, modelName, etc.)
 * @param channelType - 游戏渠道类型（可选）: 'standalone' 使用 unified_wallet，其他使用 channel_wallet
 * @param isDeveloperContext - 是否在开发者上下文中（影响超支额度）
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

  // Developer 模式: 始终从游戏所有者 (组织或个人) 的 unified_wallet 扣款
  // 开发者上下文允许更大的超支额度
  if (billingTo === 'developer') {
    console.log(`[BILLING] chargeByBillingMode: billingTo=developer, targetUser=${ownerId}, amount=$${costUsd.toFixed(8)}, isDeveloperContext=${isDeveloperContext}`)

    const result = await chargeWallet(ownerId, costUsd, {
      ...options,
      isDeveloperContext: true  // 开发者付费模式，使用开发者超支额度
    })
    return {
      ...result,
      chargedUserId: ownerId,
      walletType: 'unified'
    }
  }

  // Player 模式: 根据渠道类型选择钱包
  // - standalone 渠道: 使用玩家的 unified_wallet
  // - 非 standalone 渠道 (steam_*, ios, android, epic): 使用 channel_player_wallet
  const useChannelWallet = isNonStandaloneChannel(channelType)

  if (useChannelWallet) {
    // 非 standalone 渠道: 从玩家的渠道钱包扣款
    // 渠道钱包不支持超支（channel_wallet 没有超支逻辑）
    const gameId = options.gameId
    if (!gameId) {
      // Channel wallet requires a valid gameId
      return {
        success: false,
        newBalance: 0,
        error: 'Channel wallet requires a valid gameId',
        chargedUserId: playerId,
        walletType: 'channel' as const
      }
    }
    console.log(`[BILLING] chargeByBillingMode: mode=player, channel=${channelType}, walletType=channel, gameId=${gameId}, playerId=${playerId}, amount=$${costUsd.toFixed(8)}`)

    const channelOptions: ChannelChargeOptions = {
      modelUsageId: options.modelUsageId,
      modelName: options.modelName,
      provider: options.provider,
      promptTokens: options.promptTokens,
      completionTokens: options.completionTokens,
      totalTokens: options.totalTokens,
      description: options.description
    }

    const result = await chargeChannelWallet(gameId, playerId, costUsd, channelOptions)
    return {
      ...result,
      chargedUserId: playerId,
      walletType: 'channel'
    }
  } else {
    // standalone 渠道: 从玩家的 unified_wallet 扣款
    // 启用 useExclusiveFirst: 先扣该游戏的专属余额，再扣通用余额
    console.log(`[BILLING] chargeByBillingMode: mode=player, channel=${channelType || 'standalone'}, walletType=unified, playerId=${playerId}, amount=$${costUsd.toFixed(8)}, useExclusiveFirst=true, isDeveloperContext=${isDeveloperContext}`)

    const result = await chargeWallet(playerId, costUsd, {
      ...options,
      useExclusiveFirst: true,  // 启用专属余额优先扣款
      isDeveloperContext  // 传递开发者上下文（影响超支额度）
    })
    return {
      ...result,
      chargedUserId: playerId,
      walletType: 'unified'
    }
  }
}
