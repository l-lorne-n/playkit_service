import { defineModel } from "../define"

export default defineModel({
  modelName: "gemini-2.5-pro",
  modelType: "text" as const,
  modelsDevId: "google/gemini-2.5-pro",
  display: {
    description: "{\"zh-CN\":\"gemini-2.5-pro综合能力很强，不论是在游戏中做翻译、设计还是对话，都能力很强。但是要注意其思考时间很长。\",\"en\":\"Gemini-2.5-Pro demonstrates formidable capabilities across a broad spectrum, excelling equally in translation, design, and conversational tasks within gaming contexts. However, it is important to note that it requires a considerable amount of processing time.\",\"zh-TW\":\"Gemini-2.5-Pro demonstrates formidable capabilities across a broad spectrum, excelling equally in translation, design, and conversational tasks within gaming contexts. However, it is important to note that it requires a considerable amount of processing time.\"}",
    icon: "google",
    series: "Gemini",
  },
  capability: {
    supportsImageInput: true,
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
      provider: "gateway",
      correspondingModelName: "google/gemini-2.5-pro",
      weight: 100,
      priority: 2,
      enabled: true,
    },
    {
      provider: "jiekou",
      correspondingModelName: "gemini-2.5-pro",
      weight: 100,
      enabled: true,
    },
  ],
})
