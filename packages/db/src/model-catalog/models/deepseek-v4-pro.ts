import { defineModel } from "../define"

export default defineModel({
  modelName: "deepseek-v4-pro",
  modelType: "text" as const,
  modelsDevId: "deepseek/deepseek-v4-pro",
  display: {
    description: "DeepSeek V4 Pro：推理与复杂任务能力更强的旗舰对话模型。",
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
    inputUsdPerMtok: "0.43500000",
    outputUsdPerMtok: "0.87000000",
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
      correspondingModelName: "deepseek/deepseek-v4-pro",
      weight: 100,
      enabled: true,
    },
  ],
})
