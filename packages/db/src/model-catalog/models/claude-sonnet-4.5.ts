import { defineModel } from "../define"

export default defineModel({
  modelName: "claude-sonnet-4.5",
  modelType: "text" as const,
  modelsDevId: "anthropic/claude-sonnet-4-5",
  display: {
    description: "{\"zh-CN\":\"Anthropic Claude 4 家族的 Sonnet 档，兼顾速度与智能。官方称其为“最强的编码模型”，也是构建复杂 Agent 的首选；支持扩展思考、工具调用与图片输入，上下文 20 万 token。适合规则生成、复杂逻辑与 Agent 化玩法。\",\"en\":\"The Sonnet tier of Anthropic's Claude 4 family — balancing speed and intelligence. Anthropic calls it its best coding model and the strongest for building complex agents; supports extended thinking, tool use, and image input, with a 200k-token context. Suited to rule generation, complex logic, and agentic gameplay.\",\"zh-TW\":\"Anthropic Claude 4 家族的 Sonnet 檔，兼顧速度與智慧。官方稱其為「最強的程式模型」，也是建構複雜 Agent 的首選；支援延伸思考、工具呼叫與圖片輸入，上下文 20 萬 token。適合規則生成、複雜邏輯與 Agent 化玩法。\"}",
    icon: "claude",
    series: "Claude",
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
    inputUsdPerMtok: "3.00000000",
    outputUsdPerMtok: "15.00000000",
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
      correspondingModelName: "anthropic/claude-sonnet-4-5",
      weight: 100,
      priority: 2,
      enabled: true,
    },
    {
      provider: "jiekou",
      sdkType: "anthropic" as const,
      baseUrl: "https://api.highwayapi.ai/anthropic/v1",
      correspondingModelName: "claude-sonnet-4-5-20250929",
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
      correspondingModelName: "claude-sonnet-4-5-20250929",
      weight: 100,
      priority: 1,
      enabled: true,
    },
    {
      // OFFICIAL first-party binding (disabled). A studio's own Anthropic key
      // (BYOK) activates this route via Anthropic directly; otherwise it never serves.
      provider: "anthropic",
      correspondingModelName: "claude-sonnet-4-5-20250929",
      weight: 0,
      priority: 9,
      enabled: false,
      isOfficial: true,
    },
  ],
})
