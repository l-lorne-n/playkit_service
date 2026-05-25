import { defineModel } from "../define"

export default defineModel({
  modelName: "whisper-large",
  modelType: "transcription" as const,
  display: {
    description: "{\"zh-CN\":\"本模型实际指向whisper-large-v3-turbo。这是一个无需指定语言的语音转文字模型，可以在你的游戏中加入语音互动等功能。测试期间价格为临时价格。\"}",
    series: "OpenAI",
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
      provider: "v36",
      correspondingModelName: "whisper-large-v3-turbo",
      weight: 100,
      enabled: true,
      pricing: {
        billingMode: "call" as const,
        usdCostPerCall: "0.00142857",
        inputUsdPerMtok: "0.00000000",
        outputUsdPerMtok: "0.00000000",
        billingEnabled: true,
      },
    },
  ],
})
