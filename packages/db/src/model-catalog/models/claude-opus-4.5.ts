import { defineModel } from "../define"

export default defineModel({
  modelName: "claude-opus-4.5",
  modelType: "text" as const,
  display: {
    description: "{\"en\":\"A large language model with superior literary expression capabilities. Beyond this, should the game incorporate rule-based generation or other logical gameplay mechanics, this model would also prove well-suited.\",\"zh-CN\":\"一个在文学表现上较好的大语言模型，除此之外如果游戏中有规则的生成等逻辑化的玩法，本模型也较为适合。\",\"zh-TW\":\"A large language model with superior literary expression capabilities. Beyond this, should the game incorporate rule-based generation or other logical gameplay mechanics, this model would also prove well-suited.\"}",
    icon: "claude",
    series: "Claude",
    speed: 3,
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
      weight: 100,
      enabled: true,
      pricing: {
        billingMode: "token" as const,
        usdCostPerCall: "0.01000000",
        inputUsdPerMtok: "5.00000000",
        outputUsdPerMtok: "25.00000000",
        billingEnabled: true,
      },
    },
    {
      provider: "v36",
      correspondingModelName: "claude-opus-4-5-20251101",
      weight: 100,
      enabled: true,
      pricing: {
        billingMode: "hybrid" as const,
        usdCostPerCall: "0.00250000",
        inputUsdPerMtok: "5.00000000",
        outputUsdPerMtok: "25.00000000",
        billingEnabled: true,
      },
    },
  ],
})
