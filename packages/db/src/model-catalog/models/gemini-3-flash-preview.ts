import { defineModel } from "../define"

export default defineModel({
  modelName: "gemini-3-flash-preview",
  modelType: "text" as const,
  modelsDevId: "google/gemini-3-flash-preview",
  display: {
    description: "{\"zh-CN\":\"Gemini 3 家族的 Flash 档（预览版），低延迟、高性价比，支持原生思考与文本/图片/音频/视频多模态输入，上下文 100 万 token。适合需要即时反馈又要一定推理能力的 AI 玩法。\",\"en\":\"The Flash tier of Google's Gemini 3 family (preview) — low latency and strong price-performance, with native thinking and multimodal text/image/audio/video input and a 1M-token context. Suited to AI gameplay that needs instant responses with some reasoning.\",\"zh-TW\":\"Gemini 3 家族的 Flash 檔（預覽版），低延遲、高性價比，支援原生思考與文字/圖片/音訊/影片多模態輸入，上下文 100 萬 token。適合需要即時回饋又要一定推理能力的 AI 玩法。\"}",
    icon: "google",
    series: "Gemini",
    speed: 4,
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
    inputUsdPerMtok: "0.50000000",
    outputUsdPerMtok: "3.00000000",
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
    // demoted to the priority-2 failover tier (50/50). Revert to the standard
    // topology by restoring gateway→priority 2 and dropping the priority fields
    // on jiekou/302 (which default back to the priority-1 primary tier).
    {
      provider: "gateway",
      correspondingModelName: "google/gemini-3-flash-preview",
      weight: 100,
      priority: 1,
      enabled: true,
    },
    {
      provider: "jiekou",
      sdkType: "google" as const,
      baseUrl: "https://api.highwayapi.ai/gemini/v1",
      correspondingModelName: "gemini-3-flash-preview",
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
      correspondingModelName: "gemini-3-flash-preview",
      weight: 100,
      priority: 2,
      enabled: true,
    },
  ],
})
