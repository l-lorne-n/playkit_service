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
      priority: 1,
      enabled: true,
    },
    {
      // 302.ai aggregator, OpenAI-compatible protocol. createOpenAI.chat()
      // appends /chat/completions to baseUrl.
      provider: "302ai",
      sdkType: "openai-compatible" as const,
      baseUrl: "https://api.302.ai/v1",
      correspondingModelName: "gpt-5",
      weight: 100,
      priority: 1,
      enabled: true,
    },
    {
      // Vercel AI Gateway as the priority-2 failover backstop.
      provider: "gateway",
      correspondingModelName: "openai/gpt-5",
      weight: 100,
      priority: 2,
      enabled: true,
    },
    {
      // OFFICIAL first-party binding (disabled). A studio's own OpenAI key (BYOK)
      // activates this route via OpenAI directly; otherwise it never serves.
      provider: "openai",
      correspondingModelName: "gpt-5",
      weight: 0,
      priority: 9,
      enabled: false,
      isOfficial: true,
    },
  ],
})
