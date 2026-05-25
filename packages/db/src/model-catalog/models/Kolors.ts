import { defineModel } from "../define"

export default defineModel({
  modelName: "Kolors",
  modelType: "image" as const,
  display: {
    description: "Kolors是快手开源的图像生成模型，擅长realistic风格，可以使用中文提示词",
    series: "Kolors",
  },
  capability: {
    sizeValidation: {
      mode: "explicit" as const,
      allowedSizes: ["256x256","512x512","1024x1024","1152x896","768x1024","1024x576","576x1024","1024x640","640x1024"] as const,
    },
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
      pricing: {
        billingMode: "call" as const,
        usdCostPerCall: "0.07142857",
        inputUsdPerMtok: "0.00214286",
        outputUsdPerMtok: "0.01071429",
        billingEnabled: true,
      },
    },
  ],
})
