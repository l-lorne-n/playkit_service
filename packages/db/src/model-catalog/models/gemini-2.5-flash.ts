import { defineModel } from "../define"

export default defineModel({
  modelName: "gemini-2.5-flash",
  modelType: "text" as const,
  modelsDevId: "google/gemini-2.5-flash",
  display: {
    description: "Gemini 2.5 Flash是一个均衡了响应速度和响应质量的模型，非常适合需要即时反馈的AI游戏玩法。",
    icon: "google",
    series: "Gemini",
  },
  capability: {
    supportsImageInput: true,
    supportsAudioInput: true,
    sizeValidation: null,
    // models.dev:start
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    supportsReasoning: true,
    supportsToolCall: true,
    supportsStructuredOutput: true,
    // models.dev:end
  },
  pricing: {
    billingMode: "token" as const,
    usdCostPerCall: "0.01000000",
    inputUsdPerMtok: "0.30000000",
    outputUsdPerMtok: "2.50000000",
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
      correspondingModelName: "google/gemini-2.5-flash",
      weight: 100,
      priority: 2,
      enabled: true,
    },
    {
      provider: "jiekou",
      correspondingModelName: "gemini-2.5-flash",
      weight: 100,
      enabled: true,
    },
  ],
})
