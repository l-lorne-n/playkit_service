import { defineModel } from "../define"

export default defineModel({
  modelName: "deepseek-v4-pro",
  modelType: "text" as const,
  modelsDevId: "deepseek/deepseek-v4-pro",
  display: {
    description: "{\"zh-CN\":\"DeepSeek V4 的旗舰版（开源，1.6T/49B MoE），数学、STEM 与代码能力领先开源模型，整体对标顶尖闭源模型，在 Agentic Coding 上达到开源 SOTA；上下文 100 万 token。适合规则生成、复杂逻辑等对质量要求高的玩法。\",\"en\":\"The flagship tier of DeepSeek V4 (open-source, 1.6T/49B MoE): leads open models in math, STEM, and coding, rivals top closed-source models overall, and is open-source SOTA on agentic-coding benchmarks, with a 1M-token context. Suited to higher-stakes gameplay like rule generation and complex logic.\",\"zh-TW\":\"DeepSeek V4 的旗艦版（開源，1.6T/49B MoE），數學、STEM 與程式能力領先開源模型，整體對標頂尖閉源模型，在 Agentic Coding 上達到開源 SOTA；上下文 100 萬 token。適合規則生成、複雜邏輯等對品質要求高的玩法。\"}",
    icon: "deepseek",
    series: "DeepSeek",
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
    inputUsdPerMtok: "0.43500000",
    outputUsdPerMtok: "0.87000000",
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
      correspondingModelName: "deepseek-reasoner",
      weight: 100,
      priority: 1,
      enabled: true,
      isOfficial: true,
    },
    {
      provider: "gateway",
      correspondingModelName: "deepseek/deepseek-v4-pro",
      weight: 100,
      priority: 2,
      enabled: true,
    },
  ],
})
