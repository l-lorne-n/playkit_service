import { defineModel } from "../define"

export default defineModel({
  modelName: "gpt-4.1-mini",
  modelType: "text" as const,
  modelsDevId: "openai/gpt-4.1-mini",
  display: {
    description: "{\"zh-CN\":\"OpenAI GPT-4.1 的小型版，响应快、成本低，擅长指令遵循与工具调用，图像理解尤为出色（多项图像基准优于 GPT-4o）；上下文约 100 万 token，支持图片输入。适合需要快速、低成本对话的游戏场景。\",\"en\":\"OpenAI's smaller, faster GPT-4.1: low latency and low cost, strong at instruction following and tool calling, with notably strong image understanding (beats GPT-4o on several image benchmarks). ~1M-token context with image input. Good for fast, cost-efficient in-game dialogue.\",\"zh-TW\":\"OpenAI GPT-4.1 的小型版，回應快、成本低，擅長指令遵循與工具呼叫，影像理解尤為出色（多項影像基準優於 GPT-4o）；上下文約 100 萬 token，支援圖片輸入。適合需要快速、低成本對話的遊戲場景。\"}",
    series: "OpenAI",
  },
  capability: {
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
    outputUsdPerMtok: "1.60000000",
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
      sdkType: "openai-compatible" as const,
      correspondingModelName: "gpt-4.1-mini",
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
      correspondingModelName: "gpt-4.1-mini",
      weight: 100,
      priority: 1,
      enabled: true,
    },
  ],
})
