import "server-only"

import {
  chargeWallet,
  ensureWallet,
  recordModelUsage,
  type PlatformModelTemplate,
} from "@playkit/db"

const VOICE_DESIGN_USD_PER_10K_CHARS = 2
const CHARS_PER_MTOK = 1_000_000

export type DashboardTtsChargeResult = {
  charged: boolean
  totalCostUsd: number
  usageRecordId?: string
  transactionId?: string
  error?: string
}

export function estimateVoiceDesignCostUsd(characterCount: number): number {
  if (characterCount <= 0) return 0
  return (characterCount / 10_000) * VOICE_DESIGN_USD_PER_10K_CHARS
}

export async function recordVoiceDesignCharge(args: {
  ownerId: string
  userId: string
  characterCount: number
  provider: string
  requestId?: string
}): Promise<DashboardTtsChargeResult> {
  const totalCostUsd = estimateVoiceDesignCostUsd(args.characterCount)
  return recordDashboardTtsCharge({
    ownerId: args.ownerId,
    userId: args.userId,
    modelName: "minimax-voice-design",
    provider: args.provider,
    characterCount: args.characterCount,
    totalCostUsd,
    inputCostUsdPerMtok: VOICE_DESIGN_USD_PER_10K_CHARS * 100,
    requestId: args.requestId,
    description: "Dashboard voice design preview",
  })
}

export async function recordVoiceActivationCharge(args: {
  ownerId: string
  userId: string
  template: PlatformModelTemplate
  characterCount: number
  requestId?: string
}): Promise<DashboardTtsChargeResult> {
  const inputCostUsdPerMtok = Number(args.template.input_cost_usd_per_mtok ?? 0)
  const totalCostUsd =
    args.characterCount > 0
      ? (args.characterCount / CHARS_PER_MTOK) * inputCostUsdPerMtok
      : 0

  return recordDashboardTtsCharge({
    ownerId: args.ownerId,
    userId: args.userId,
    modelName: args.template.model_name,
    provider: args.template.provider,
    characterCount: args.characterCount,
    totalCostUsd,
    inputCostUsdPerMtok,
    actualTemplateId: args.template.id,
    requestId: args.requestId,
    description: "Dashboard custom voice activation",
  })
}

async function recordDashboardTtsCharge(args: {
  ownerId: string
  userId: string
  modelName: string
  provider: string
  characterCount: number
  totalCostUsd: number
  inputCostUsdPerMtok: number
  actualTemplateId?: string
  requestId?: string
  description: string
}): Promise<DashboardTtsChargeResult> {
  const totalCostUsd = Number(args.totalCostUsd.toFixed(8))
  const characterCount = Math.max(0, Math.ceil(args.characterCount))

  const usageRecord = await recordModelUsage({
    gameId: null,
    userId: args.userId,
    modelName: args.modelName,
    provider: args.provider,
    promptTokens: characterCount,
    completionTokens: 0,
    totalTokens: characterCount,
    totalCostUsd,
    inputCostSnapshot: args.inputCostUsdPerMtok,
    outputCostSnapshot: 0,
    usdCostPerCallSnapshot: 0,
    discountRateSnapshot: 1,
    requestedModelName: args.modelName,
    actualTemplateId: args.actualTemplateId,
    selectionReason: "direct",
    requestId: args.requestId,
  })

  if (totalCostUsd <= 0) {
    return {
      charged: true,
      totalCostUsd,
      usageRecordId: usageRecord.id,
    }
  }

  await ensureWallet(args.ownerId)
  const charge = await chargeWallet(args.ownerId, totalCostUsd, {
    gameId: null,
    modelUsageId: usageRecord.id,
    modelName: args.modelName,
    provider: args.provider,
    promptTokens: characterCount,
    completionTokens: 0,
    totalTokens: characterCount,
    description: args.description,
    isDeveloperContext: true,
  })

  return {
    charged: charge.success,
    totalCostUsd,
    usageRecordId: usageRecord.id,
    transactionId: charge.transactionId,
    error: charge.error,
  }
}
