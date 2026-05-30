import { defineModel } from "../define"

export default defineModel({
  modelName: "flux-1-schnell",
  modelType: "image" as const,
  display: {
    description: "{\"zh-CN\":\"Black Forest Labs 的开源文生图模型（Apache-2.0，可商用），经蒸馏仅需 1–4 步即可出图，速度快、画质高，适合快速生成游戏概念图与美术草图。\",\"en\":\"Black Forest Labs' open-source text-to-image model (Apache-2.0, commercial use OK). The distilled \\\"schnell\\\" (fast) variant generates in just 1–4 steps — quick and high-quality, ideal for rapidly drafting game concept art.\",\"zh-TW\":\"Black Forest Labs 的開源文生圖模型（Apache-2.0，可商用），經蒸餾僅需 1–4 步即可出圖，速度快、畫質高，適合快速生成遊戲概念圖與美術草圖。\"}",
    series: "Flux",
  },
  capability: {
    sizeValidation: {
      mode: "explicit" as const,
      allowedSizes: ["256x256","512x512","1024x1024","1024x768","768x1024","1024x576","576x1024","1024x640","640x1024"] as const,
    },
  },
  pricing: {
    billingMode: "call" as const,
    usdCostPerCall: "0.00300000",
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
      provider: "replicate",
      correspondingModelName: "black-forest-labs/flux-schnell",
      weight: 100,
      priority: 2,
      enabled: true,
    },
    {
      provider: "v36",
      correspondingModelName: "flux-1-schnell",
      weight: 100,
      enabled: true,
    },
  ],
})
