import { defineModel } from "../define"

export default defineModel({
  modelName: "gpt-5.5",
  modelType: "text" as const,
  modelsDevId: "openai/gpt-5.5",
  display: {
    description: "{\"zh-CN\":\"OpenAI GPT-5.5 旗舰文本模型，推理、工具调用与结构化输出全面增强，可输入文本与图片，上下文 100 万+ token。适合复杂逻辑、规则生成与 Agent 化玩法。\",\"en\":\"OpenAI's GPT-5.5 flagship — stronger reasoning, tool calls, and structured output, with text/image input and a 1M+ token context. Suited to complex logic, rule generation, and agentic gameplay.\",\"zh-TW\":\"OpenAI GPT-5.5 旗艦文字模型，推理、工具呼叫與結構化輸出全面增強，可輸入文字與圖片，上下文 100 萬+ token。適合複雜邏輯、規則生成與 Agent 化玩法。\"}",
    icon: "openai",
    series: "OpenAI",
  },
  capability: {
    supportsImageInput: true,
    // models.dev:start
    contextWindow: 1050000,
    maxOutputTokens: 128000,
    supportsReasoning: true,
    supportsToolCall: true,
    supportsStructuredOutput: true,
    // models.dev:end
  },
  pricing: {
    billingMode: "hybrid" as const,
    usdCostPerCall: "0.00300000",
    inputUsdPerMtok: "5.00000000",
    outputUsdPerMtok: "30.00000000",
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
      // Jiekou.AI OpenAI-compatible endpoint (provider default base url).
      provider: "jiekou",
      sdkType: "openai-compatible" as const,
      correspondingModelName: "gpt-5.5",
      weight: 100,
      enabled: true,
    },
    {
      // 302.ai aggregator, OpenAI-compatible protocol. createOpenAI.chat()
      // appends /chat/completions to baseUrl.
      provider: "302ai",
      sdkType: "openai-compatible" as const,
      baseUrl: "https://api.302.ai/v1",
      correspondingModelName: "gpt-5.5",
      weight: 100,
      enabled: true,
    },
    {
      // Vercel AI Gateway as the priority-2 failover backstop.
      provider: "gateway",
      correspondingModelName: "openai/gpt-5.5",
      weight: 100,
      priority: 2,
      enabled: true,
    },
    {
      // OFFICIAL first-party binding (disabled). A studio's own OpenAI key (BYOK)
      // activates this route via OpenAI directly; otherwise it never serves.
      provider: "openai",
      correspondingModelName: "gpt-5.5",
      weight: 0,
      priority: 9,
      enabled: false,
      isOfficial: true,
    },
  ],
})
