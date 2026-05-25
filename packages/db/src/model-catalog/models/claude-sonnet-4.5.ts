import { defineModel } from "../define"

export default defineModel({
  modelName: "claude-sonnet-4.5",
  modelType: "text" as const,
  display: {
    description: "{}",
    icon: "claude",
    series: "Claude",
  },
  capability: {
    supportsImageInput: true,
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
      provider: "gateway",
      correspondingModelName: "anthropic/claude-opus-4.5",
      weight: 0,
      enabled: true,
      pricing: {
        billingMode: "token" as const,
        usdCostPerCall: "0.01000000",
        inputUsdPerMtok: "3.00000000",
        outputUsdPerMtok: "15.00000000",
        billingEnabled: true,
      },
    },
    {
      provider: "jiekou",
      correspondingModelName: "claude-sonnet-4-5-20250929",
      weight: 100,
      enabled: true,
      pricing: {
        billingMode: "token" as const,
        usdCostPerCall: "0.01000000",
        inputUsdPerMtok: "3.00000000",
        outputUsdPerMtok: "15.00000000",
        billingEnabled: true,
      },
    },
  ],
})
