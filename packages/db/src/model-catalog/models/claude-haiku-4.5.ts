import { defineModel } from "../define"

export default defineModel({
  modelName: "claude-haiku-4.5",
  modelType: "text" as const,
  modelsDevId: "anthropic/claude-haiku-4-5",
  display: {
    description: "{\"zh-CN\":\"Claude 家族中最快、最轻量的 Haiku 档，延迟低、成本低，适合高频对话、NPC 闲聊、实时反馈等对速度敏感的玩法；支持工具调用与图片输入。\",\"en\":\"The fastest, lightest Haiku tier of the Claude family — low latency and low cost, suited to high-frequency dialogue, NPC chatter, and real-time feedback where speed matters; supports tool use and image input.\",\"zh-TW\":\"Claude 家族中最快、最輕量的 Haiku 檔，延遲低、成本低，適合高頻對話、NPC 閒聊、即時回饋等對速度敏感的玩法；支援工具呼叫與圖片輸入。\"}",
    icon: "claude",
    series: "Claude",
    speed: 5,
  },
  capability: {
    supportsImageInput: true,
    // models.dev:start
    contextWindow: 200000,
    maxOutputTokens: 64000,
    supportsReasoning: true,
    supportsToolCall: true,
    // models.dev:end
  },
  pricing: {
    billingMode: "token" as const,
    usdCostPerCall: "0.01000000",
    inputUsdPerMtok: "1.00000000",
    outputUsdPerMtok: "5.00000000",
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
      correspondingModelName: "anthropic/claude-haiku-4-5",
      weight: 100,
      priority: 2,
      enabled: true,
    },
    {
      provider: "jiekou",
      sdkType: "anthropic" as const,
      baseUrl: "https://api.highwayapi.ai/anthropic/v1",
      correspondingModelName: "claude-haiku-4-5-20251001",
      weight: 100,
      priority: 1,
      enabled: true,
    },
    {
      // 302.ai aggregator, native Anthropic protocol. createAnthropic appends
      // /messages to baseUrl.
      provider: "302ai",
      sdkType: "anthropic" as const,
      baseUrl: "https://api.302.ai/v1",
      correspondingModelName: "claude-haiku-4-5-20251001",
      weight: 100,
      priority: 1,
      enabled: true,
    },
    {
      // OFFICIAL first-party binding (disabled). A studio's own Anthropic key
      // (BYOK) activates this route via Anthropic directly; otherwise it never serves.
      provider: "anthropic",
      correspondingModelName: "claude-haiku-4-5-20251001",
      weight: 0,
      priority: 9,
      enabled: false,
      isOfficial: true,
    },
  ],
})
