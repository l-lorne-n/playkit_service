import { defineModel } from "../define"

export default defineModel({
  modelName: "flux-1-schnell",
  modelType: "image" as const,
  display: {
    description: "曾经文生图开源SOTA，擅长多种风格的模型，包括游戏开发中经常需要的像素风。可以使用中文作为提示词。",
    series: "Flux",
  },
  capability: {
    sizeValidation: {
      mode: "explicit" as const,
      allowedSizes: ["256x256","512x512","1024x1024","1024x768","768x1024","1024x576","576x1024","1024x640","640x1024"] as const,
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
      provider: "replicate",
      correspondingModelName: "black-forest-labs/flux-schnell",
      weight: 0,
      enabled: true,
      pricing: {
        billingMode: "call" as const,
        usdCostPerCall: "0.00300000",
        inputUsdPerMtok: "0.00200000",
        outputUsdPerMtok: "0.01000000",
        billingEnabled: true,
      },
    },
    {
      provider: "v36",
      correspondingModelName: "flux-1-schnell",
      weight: 100,
      enabled: true,
      pricing: {
        billingMode: "call" as const,
        usdCostPerCall: "0.00300000",
        inputUsdPerMtok: "0.00214286",
        outputUsdPerMtok: "0.01071429",
        billingEnabled: true,
      },
    },
  ],
})
