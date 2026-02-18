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
  // Determine who to charge
  const targetOwnerId = config.target === 'developer'
    ? ownerId
    : config.callerUserId ?? ownerId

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
