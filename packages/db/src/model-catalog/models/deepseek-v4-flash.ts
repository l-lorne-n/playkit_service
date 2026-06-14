import { defineModel } from "../define"

export default defineModel({
  modelName: "deepseek-v4-flash",
  modelType: "text" as const,
  modelsDevId: "deepseek/deepseek-v4-flash",
  display: {
    description: "{\"zh-CN\":\"DeepSeek V4 的轻量版（开源，284B/13B MoE），主打高性价比与低延迟，推理能力接近 V4 Pro，支持思考/非思考双模式、工具调用与结构化输出，上下文 100 万 token。适合需要即时反馈的 AI 游戏玩法。\",\"en\":\"The lightweight tier of DeepSeek V4 (open-source, 284B/13B MoE): fast and economical, with reasoning that closely approaches V4 Pro. Supports Thinking/Non-Thinking modes, tool calls, and structured output, with a 1M-token context — well suited to game scenarios needing quick responses.\",\"zh-TW\":\"DeepSeek V4 的輕量版（開源，284B/13B MoE），主打高性價比與低延遲，推理能力接近 V4 Pro，支援思考/非思考雙模式、工具呼叫與結構化輸出，上下文 100 萬 token。適合需要即時回饋的 AI 遊戲玩法。\"}",
    icon: "deepseek",
    series: "DeepSeek",
    isRecommended: true,
  },
  capability: {
    // models.dev:start
    contextWindow: 1000000,
    maxOutputTokens: 384000,
    supportsReasoning: true,
    supportsToolCall: true,
    supportsStructuredOutput: true,
    // models.dev:end
  },
  pricing: {
    billingMode: "token" as const,
    usdCostPerCall: "0.01000000",
    inputUsdPerMtok: "0.14000000",
    outputUsdPerMtok: "0.28000000",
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
      // First-party DeepSeek is also the OFFICIAL binding (a studio's own DeepSeek
      // key BYOK overrides our key here). It stays the live primary, unlike the
      // disabled official bindings on aggregator-served models.
      provider: "deepseek",
      correspondingModelName: "deepseek-chat",
      weight: 100,
      priority: 1,
      enabled: true,
      isOfficial: true,
    },
    {
      provider: "gateway",
      correspondingModelName: "deepseek/deepseek-v4-flash",
      weight: 100,
      priority: 2,
      enabled: true,
    },
  ],
})
