import { defineModel } from "../define"

export default defineModel({
  modelName: "claude-opus-4.5",
  modelType: "text" as const,
  modelsDevId: "anthropic/claude-opus-4-5",
  display: {
    description: "{\"zh-CN\":\"一个在文学表现上较好的大语言模型，除此之外如果游戏中有规则的生成等逻辑化的玩法，本模型也较为适合。\",\"en\":\"A large language model with superior literary expression capabilities. Beyond this, should the game incorporate rule-based generation or other logical gameplay mechanics, this model would also prove well-suited.\",\"zh-TW\":\"一個在文學表現上較好的大型語言模型，除此之外如果遊戲中有規則的生成等邏輯化的玩法，本模型也較為適合。\"}",
    icon: "claude",
    series: "Claude",
    speed: 3,
    isRecommended: true,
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
    inputUsdPerMtok: "5.00000000",
    outputUsdPerMtok: "25.00000000",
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
      correspondingModelName: "anthropic/claude-opus-4-5",
      weight: 100,
      priority: 2,
      enabled: true,
    },
    {
      provider: "jiekou",
      sdkType: "anthropic" as const,
      baseUrl: "https://api.highwayapi.ai/anthropic/v1",
      correspondingModelName: "claude-opus-4-5-20251101",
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
      correspondingModelName: "claude-opus-4-5-20251101",
      weight: 100,
      priority: 1,
      enabled: true,
    },
    {
      // OFFICIAL first-party binding (disabled). A studio's own Anthropic key
      // (BYOK) activates this route via Anthropic directly; otherwise it never serves.
      provider: "anthropic",
      correspondingModelName: "claude-opus-4-5-20251101",
      weight: 0,
      priority: 9,
      enabled: false,
      isOfficial: true,
    },
  ],
})
