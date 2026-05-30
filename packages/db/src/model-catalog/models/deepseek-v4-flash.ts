import { defineModel } from "../define"

export default defineModel({
  modelName: "deepseek-v4-flash",
  modelType: "text" as const,
  modelsDevId: "deepseek/deepseek-v4-flash",
  display: {
    description: "DeepSeek V4 Flash：高性价比、低延迟的对话模型，适合需要即时反馈的 AI 游戏玩法。",
    icon: "deepseek",
    series: "DeepSeek",
  },
  capability: {
    sizeValidation: null,
    // models.dev:start
    contextWindow: 1000000,
    maxOutputTokens: 384000,
    supportsReasoning: true,
    supportsToolCall: true,
    supportsStructuredOutput: true,
    // models.dev:end
  },
  pricing: {
    billingMode: "token" as const,
    usdCostPerCall: "0.01000000",
    inputUsdPerMtok: "0.14000000",
    outputUsdPerMtok: "0.28000000",
    billingEnabled: true,
  },
  failover: {
    enabled: true,
    maxAttempts: 3,
    delayMs: 500,
  },
  variantSupport: { kinds: [] as const },
  providers: [
    {
      provider: "gateway",
      correspondingModelName: "deepseek/deepseek-v4-flash",
      weight: 100,
      enabled: true,
    },
  ],
})
