import { defineModel } from "../define"

export default defineModel({
  modelName: "gpt-5.4-mini",
  modelType: "text" as const,
  modelsDevId: "openai/gpt-5.4-mini",
  display: {
    description: "{\"zh-CN\":\"GPT-5.4 mini，在速度与成本间取得平衡的推理模型，支持工具调用与结构化输出，可输入文本与图片，上下文 40 万 token。适合中等复杂度、对延迟敏感的玩法。\",\"en\":\"GPT-5.4 mini — a balanced, cost-effective reasoning model with tool calls and structured output, text/image input, and a 400K-token context. Good for medium-complexity, latency-sensitive gameplay.\",\"zh-TW\":\"GPT-5.4 mini，在速度與成本間取得平衡的推理模型，支援工具呼叫與結構化輸出，可輸入文字與圖片，上下文 40 萬 token。適合中等複雜度、對延遲敏感的玩法。\"}",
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
    inputUsdPerMtok: "0.75000000",
    outputUsdPerMtok: "4.50000000",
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
      provider: "jiekou",
      sdkType: "openai-compatible" as const,
      correspondingModelName: "gpt-5.4-mini",
      weight: 100,
      enabled: true,
    },
    {
      provider: "302ai",
      sdkType: "openai-compatible" as const,
      baseUrl: "https://api.302.ai/v1",
      correspondingModelName: "gpt-5.4-mini",
      weight: 100,
      enabled: true,
    },
    {
      provider: "gateway",
      correspondingModelName: "openai/gpt-5.4-mini",
      weight: 100,
      priority: 2,
      enabled: true,
    },
    {
      // OFFICIAL first-party binding (disabled). A studio's own OpenAI key (BYOK)
      // activates this route via OpenAI directly; otherwise it never serves.
      provider: "openai",
      correspondingModelName: "gpt-5.4-mini",
      weight: 0,
      priority: 9,
      enabled: false,
      isOfficial: true,
    },
  ],
})
