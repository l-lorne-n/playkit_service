import { defineModel } from "../define"

export default defineModel({
  modelName: "deepseek-chat",
  modelType: "text" as const,
  display: {
    description: "deepseek-chat相比于deepseek-reasoner而言，更适合及时反馈性较强的游戏。但是其原生不支持格式化输出，所以虽然我们已经尽可能使其适配，但是在使用generateObject时仍可能出现意外结果。",
    icon: "deepseek",
    series: "DeepSeek",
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
      provider: "gateway",
      correspondingModelName: "deepseek/deepseek-v3.2",
      weight: 0,
      enabled: true,
      pricing: {
        billingMode: "token" as const,
        usdCostPerCall: "0.01000000",
        inputUsdPerMtok: "0.27000000",
        outputUsdPerMtok: "0.40000000",
        billingEnabled: true,
      },
    },
    {
      provider: "jiekou",
      correspondingModelName: "deepseek/deepseek-v3.1",
      weight: 100,
      enabled: true,
      pricing: {
        billingMode: "token" as const,
        usdCostPerCall: "0.01000000",
        inputUsdPerMtok: "0.27000000",
        outputUsdPerMtok: "1.00000000",
        billingEnabled: true,
      },
    },
  ],
})
