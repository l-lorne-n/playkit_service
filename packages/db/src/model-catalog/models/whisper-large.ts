import { defineModel } from "../define"

export default defineModel({
  modelName: "whisper-large",
  modelType: "transcription" as const,
  display: {
    description: "{\"zh-CN\":\"本模型实际指向whisper-large-v3-turbo。这是一个无需指定语言的语音转文字模型，可以在你的游戏中加入语音互动等功能。测试期间价格为临时价格。\",\"en\":\"This model actually points to whisper-large-v3-turbo — a speech-to-text model that needs no language specified, letting you add voice interaction to your game. Pricing is temporary during the testing period.\",\"zh-TW\":\"本模型實際指向 whisper-large-v3-turbo。這是一個無需指定語言的語音轉文字模型，可以在你的遊戲中加入語音互動等功能。測試期間價格為臨時價格。\"}",
    series: "OpenAI",
  },
  capability: {
    sizeValidation: null,
  },
  pricing: {
    billingMode: "call" as const,
    usdCostPerCall: "0.00142857",
    inputUsdPerMtok: "0.00000000",
    outputUsdPerMtok: "0.00000000",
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
      correspondingModelName: "whisper-large-v3-turbo",
      weight: 100,
      enabled: true,
    },
  ],
})
