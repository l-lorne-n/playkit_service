import { defineModel } from "../define"

export default defineModel({
  modelName: "gpt-4.1-mini",
  modelType: "text" as const,
  modelsDevId: "openai/gpt-4.1-mini",
  display: {
    description: "gpt-4.1-mini是gpt4o-mini的上位替代，响应速度快，价格便宜，回复风格多样。",
    series: "OpenAI",
  },
  capability: {
    sizeValidation: null,
    // models.dev:start
    contextWindow: 1047576,
    maxOutputTokens: 32768,
    supportsToolCall: true,
    supportsStructuredOutput: true,
    // models.dev:end
  },
  pricing: {
    billingMode: "token" as const,
    usdCostPerCall: "0.01000000",
    inputUsdPerMtok: "0.40000000",
    outputUsdPerMtok: "0.10000000",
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
      correspondingModelName: "openai/gpt-4.1-mini",
      weight: 100,
      priority: 2,
      enabled: true,
    },
    {
      provider: "jiekou",
      correspondingModelName: "gpt-4.1-mini",
      weight: 100,
      enabled: true,
    },
  ],
})
