import { defineModel } from "../define"

export default defineModel({
  modelName: "gemini-3.5-flash",
  modelType: "text" as const,
  modelsDevId: "google/gemini-3.5-flash",
  display: {
    description: "{\"zh-CN\":\"Google Gemini 3.5 系列的高速版，在速度与质量间取得平衡，支持原生思考、工具调用与结构化输出，可输入文本/图片/音频/视频，上下文 100 万 token。适合需要即时反馈又要一定推理质量的 AI 玩法。\",\"en\":\"The fast tier of Google's Gemini 3.5 family — balances speed and quality with native thinking, tool calls, and structured output. Accepts text/image/audio/video input with a 1M-token context. A great fit for gameplay that needs instant responses with solid reasoning.\",\"zh-TW\":\"Google Gemini 3.5 系列的高速版，在速度與品質間取得平衡，支援原生思考、工具呼叫與結構化輸出，可輸入文字/圖片/音訊/影片，上下文 100 萬 token。適合需要即時回饋又要一定推理品質的 AI 玩法。\"}",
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
    inputUsdPerMtok: "1.50000000",
    outputUsdPerMtok: "9.00000000",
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
      sdkType: "google" as const,
      baseUrl: "https://api.highwayapi.ai/gemini/v1",
      correspondingModelName: "gemini-3.5-flash",
      weight: 100,
      enabled: true,
    },
    {
      // 302.ai aggregator, native Gemini protocol. @ai-sdk/google appends
      // /models/{model}:streamGenerateContent to baseUrl.
      provider: "302ai",
      sdkType: "google" as const,
      baseUrl: "https://api.302.ai/v1beta",
      correspondingModelName: "gemini-3.5-flash",
      weight: 100,
      enabled: true,
    },
    {
      // Vercel AI Gateway as the priority-2 failover backstop.
      provider: "gateway",
      correspondingModelName: "google/gemini-3.5-flash",
      weight: 100,
      priority: 2,
      enabled: true,
    },
    {
      // OFFICIAL first-party binding (disabled). A studio's own Google key (BYOK)
      // activates this route via Google directly; otherwise it never serves.
      provider: "google",
      correspondingModelName: "gemini-3.5-flash",
      weight: 0,
      priority: 9,
      enabled: false,
      isOfficial: true,
    },
  ],
})
