import { chargeWallet, getWallet } from "@playkit/db"

export async function executeBilling(
  ownerId: string,
  config: {
    action: 'charge' | 'check_balance'
    target: 'developer' | 'player'
    amountUsd: number
    description?: string
    gameId?: string
    callerUserId?: string
  }
): Promise<Record<string, unknown>> {
  // 扣费金额必须是有限正数：负数/NaN 会被钱包层拒绝，这里提前给出明确的工作流错误
  if (config.action !== 'check_balance' && (!Number.isFinite(config.amountUsd) || config.amountUsd <= 0)) {
    throw new Error(`Billing node: amountUsd must be a positive number, got ${config.amountUsd}`)
  }

  // Determine who to charge.
  // 玩家扣费必须有已认证的调用者身份（public 工作流没有 userId），
  // 绝不能静默回退去扣开发者的钱包。
  if (config.target === 'player' && !config.callerUserId) {
    throw new Error('Billing node: charging the player requires an authenticated caller (player billing is not available on public workflows)')
  }
  const targetOwnerId = config.target === 'developer'
    ? ownerId
    : config.callerUserId!

  if (config.action === 'check_balance') {
    const wallet = await getWallet(targetOwnerId)
    const balance = wallet?.balance_usd ?? 0
    return {
      charged: false,
      amountUsd: 0,
      balanceAfter: balance,
      sufficient: balance >= config.amountUsd,
    }
  }

  // charge
  const result = await chargeWallet(targetOwnerId, config.amountUsd, {
    gameId: config.gameId,
    modelName: 'microbackend',
    provider: 'microbackend',
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    description: config.description ?? 'Microbackend workflow charge',
    isDeveloperContext: config.target === 'developer',
  })

  return {
    charged: result.success,
    amountUsd: config.amountUsd,
    balanceAfter: result.newBalance,
    sufficient: result.success,
  }
}
