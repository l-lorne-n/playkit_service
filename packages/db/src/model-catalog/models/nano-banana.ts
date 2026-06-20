import { defineModel } from "../define"

export default defineModel({
  modelName: "nano-banana",
  modelType: "image" as const,
  display: {
    description: "{\"zh-CN\":\"具有优异性能的图像生成和编辑模型。\",\"en\":\"An image generation and editing model with outstanding performance.\",\"zh-TW\":\"具有優異效能的圖像生成與編輯模型。\"}",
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
    billingMode: "call" as const,
    usdCostPerCall: "0.00400000",
    inputUsdPerMtok: "0.00200000",
    outputUsdPerMtok: "0.01000000",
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
      correspondingModelName: "google/gemini-2.5-flash-image",
      weight: 100,
      priority: 2,
      enabled: true,
      isMultimodalTextModel: true,
    },
    {
      provider: "302ai",
      sdkType: "google" as const,
      baseUrl: "https://api.302.ai/v1beta",
      correspondingModelName: "gemini-2.5-flash-image",
      weight: 100,
      enabled: true,
      isMultimodalTextModel: true,
    },
  ],
})
