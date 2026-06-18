import { defineModel } from "../define"

export default defineModel({
  modelName: "nano-banana-2",
  modelType: "image" as const,
  display: {
    description: "{\"zh-CN\":\"新一代图像生成与编辑模型，支持图像与 PDF 输入。\",\"en\":\"A next-generation image generation and editing model with image and PDF input.\",\"zh-TW\":\"新一代圖像生成與編輯模型，支援圖像與 PDF 輸入。\"}",
    icon: "google",
    series: "Gemini",
  },
  capability: {
    supportsImageInput: true,
    sizeValidation: {
      mode: "aspect" as const,
      aspectRatioMap: {"1120x896":"5:4","1152x896":"4:3","1248x832":"3:2","1344x576":"21:9","1344x768":"16:9","768x1344":"9:16","832x1248":"2:3","896x1120":"4:5","896x1152":"3:4","1024x1024":"1:1"},
    },
  },
  pricing: {
    // Seeded proportionally from nano-banana (models.dev output cost 2×: 30 → 60).
    // Image per-call price is human-owned — confirm before relying on it.
    billingMode: "call" as const,
    usdCostPerCall: "0.00800000",
    inputUsdPerMtok: "0.00400000",
    outputUsdPerMtok: "0.02000000",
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
      provider: "302ai",
      sdkType: "google" as const,
      baseUrl: "https://api.302.ai/v1beta",
      correspondingModelName: "gemini-3.1-flash-image-preview",
      weight: 100,
      enabled: true,
      isMultimodalTextModel: true,
    },
    {
      provider: "gateway",
      correspondingModelName: "google/gemini-3.1-flash-image-preview",
      weight: 100,
      priority: 2,
      enabled: true,
      isMultimodalTextModel: true,
    },
  ],
})
