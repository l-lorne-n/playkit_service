import { defineModel } from "../define"

export default defineModel({
  modelName: "tripo-v3",
  modelType: "3d" as const,
  display: {
    description: "{}",
    icon: "tripo",
    series: "Tripo",
    speed: 1,
  },
  capability: {
    sizeValidation: null,
  },
  failover: {
    enabled: true,
    maxAttempts: 3,
    delayMs: 500,
  },
  variantSupport: { kinds: [] as const },
  providers: [
    {
      provider: "tripo",
      correspondingModelName: "v3.0-20250812",
      weight: 100,
      enabled: true,
      pricing: {
        billingMode: "call" as const,
        usdCostPerCall: "0.30000000",
        inputUsdPerMtok: "0.00200000",
        outputUsdPerMtok: "0.01000000",
        billingEnabled: true,
      },
    },
  ],
})
