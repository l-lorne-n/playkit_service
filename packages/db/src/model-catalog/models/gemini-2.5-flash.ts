import { defineModel } from "../define"

export default defineModel({
  modelName: "gemini-2.5-flash",
  modelType: "text" as const,
  modelsDevId: "google/gemini-2.5-flash",
  display: {
    description: "{\"zh-CN\":\"Google 在速度与质量间取得平衡的高性价比模型，主打低延迟、高并发并支持推理；可输入文本、图片、音频与视频，上下文 100 万 token。非常适合需要即时反馈的 AI 游戏玩法。\",\"en\":\"Google's best price-performance model — built for low-latency, high-volume tasks and capable of reasoning. Accepts text, image, audio, and video input, with a 1M-token context. A great fit for AI gameplay that needs instant responses.\",\"zh-TW\":\"Google 在速度與品質間取得平衡的高性價比模型，主打低延遲、高並發並支援推理；可輸入文字、圖片、音訊與影片，上下文 100 萬 token。非常適合需要即時回饋的 AI 遊戲玩法。\"}",
    icon: "google",
    series: "Gemini",
    isRecommended: true,
  },
  capability: {
    supportsImageInput: true,
    supportsAudioInput: true,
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
    inputUsdPerMtok: "0.30000000",
    outputUsdPerMtok: "2.50000000",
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
      correspondingModelName: "google/gemini-2.5-flash",
      weight: 100,
      priority: 1,
      enabled: true,
    },
    {
      provider: "jiekou",
      sdkType: "google" as const,
      baseUrl: "https://api.highwayapi.ai/gemini/v1",
      correspondingModelName: "gemini-2.5-flash",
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
      correspondingModelName: "gemini-2.5-flash",
      weight: 100,
      priority: 2,
      enabled: true,
    },
  ],
})
