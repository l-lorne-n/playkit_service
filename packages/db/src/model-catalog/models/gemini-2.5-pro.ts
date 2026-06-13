import { defineModel } from "../define"

export default defineModel({
  modelName: "gemini-2.5-pro",
  modelType: "text" as const,
  modelsDevId: "google/gemini-2.5-pro",
  display: {
    description: "{\"zh-CN\":\"gemini-2.5-pro综合能力很强，不论是在游戏中做翻译、设计还是对话，都能力很强。但是要注意其思考时间很长。\",\"en\":\"Gemini-2.5-Pro demonstrates formidable capabilities across a broad spectrum, excelling equally in translation, design, and conversational tasks within gaming contexts. However, it is important to note that it requires a considerable amount of processing time.\",\"zh-TW\":\"gemini-2.5-pro 綜合能力很強，不論是在遊戲中做翻譯、設計還是對話，都能力很強。但是要注意其思考時間很長。\"}",
    icon: "google",
    series: "Gemini",
    isRecommended: true,
  },
  capability: {
    supportsImageInput: true,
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
    // EXPERIMENT (streaming smoothness test): gateway-first. Vercel AI Gateway
    // (native Google) is the sole primary tier; jiekou/Highway + 302.ai are
    // demoted to the priority-2 failover tier (50/50). Revert by restoring
    // gateway→priority 2 and dropping the priority fields on jiekou/302.
    {
      provider: "gateway",
      correspondingModelName: "google/gemini-2.5-pro",
      weight: 100,
      priority: 1,
      enabled: true,
    },
    {
      provider: "jiekou",
      sdkType: "google" as const,
      baseUrl: "https://api.highwayapi.ai/gemini/v1",
      correspondingModelName: "gemini-2.5-pro",
      weight: 100,
      priority: 2,
      enabled: true,
    },
    {
      // 302.ai aggregator, native Gemini protocol. @ai-sdk/google appends
      // /models/{model}:streamGenerateContent to baseUrl.
      provider: "302ai",
      sdkType: "google" as const,
      baseUrl: "https://api.302.ai/v1beta",
      correspondingModelName: "gemini-2.5-pro",
      weight: 100,
      priority: 2,
      enabled: true,
    },
  ],
})
