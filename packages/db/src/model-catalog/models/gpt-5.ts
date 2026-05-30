import { defineModel } from "../define"

export default defineModel({
  modelName: "gpt-5",
  modelType: "text" as const,
  modelsDevId: "openai/gpt-5",
  display: {
    description: "{\"zh-CN\":\"适合简单的逻辑化任务。\",\"en\":\"Suitable for simple logical tasks.\",\"zh-TW\":\"Suitable for simple logical tasks.\"}",
    icon: "openai",
    series: "OpenAI",
  },
  capability: {
    supportsImageInput: true,
    sizeValidation: null,
    // models.dev:start
    contextWindow: 400000,
    maxOutputTokens: 128000,
    supportsReasoning: true,
    supportsToolCall: true,
    supportsStructuredOutput: true,
    // models.dev:end
  },
  pricing: {
    billingMode: "hybrid" as const,
    usdCostPerCall: "0.00300000",
    inputUsdPerMtok: "1.25000000",
    outputUsdPerMtok: "10.00000000",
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
      provider: "v36",
      correspondingModelName: "gpt-5",
      weight: 100,
      enabled: true,
    },
  ],
})
