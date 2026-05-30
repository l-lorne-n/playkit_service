import { defineModel } from "../define"

export default defineModel({
  modelName: "Kolors",
  modelType: "image" as const,
  display: {
    description: "{\"zh-CN\":\"快手开源的文生图模型（基于 SDXL），擅长写实风格，中英文提示词与画面内中英文字渲染都支持良好。\",\"en\":\"Kuaishou's open-source text-to-image model (SDXL-based); strong at photorealistic generation and handles both Chinese and English prompts and in-image text.\",\"zh-TW\":\"快手開源的文生圖模型（基於 SDXL），擅長寫實風格，中英文提示詞與畫面內中英文字渲染都支援良好。\"}",
    series: "Kolors",
  },
  capability: {
    sizeValidation: {
      mode: "explicit" as const,
      allowedSizes: ["256x256","512x512","1024x1024","1152x896","768x1024","1024x576","576x1024","1024x640","640x1024"] as const,
    },
  },
  pricing: {
    billingMode: "call" as const,
    usdCostPerCall: "0.07142857",
    inputUsdPerMtok: "0.00214286",
    outputUsdPerMtok: "0.01071429",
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
      provider: "v36",
      correspondingModelName: "Kolors",
      weight: 100,
      enabled: true,
    },
  ],
})
