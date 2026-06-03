import { defineModel } from "../define"

export default defineModel({
  modelName: "minimax-speech-2.8-turbo",
  modelType: "tts" as const,
  display: {
    description:
      '{"zh-CN":"MiniMax speech-2.8-turbo 文本转语音模型，低延迟、支持多语种与情绪、语速、音量、语调控制，可为游戏加入语音播报、配音与语音互动。测试期间价格为临时价格。","en":"MiniMax speech-2.8-turbo text-to-speech model — low latency, multilingual, with control over emotion, speed, volume, and pitch. Add voice-over, narration, and spoken interaction to your game. Pricing is temporary during the testing period.","zh-TW":"MiniMax speech-2.8-turbo 文字轉語音模型，低延遲、支援多語種與情緒、語速、音量、語調控制，可為遊戲加入語音播報、配音與語音互動。測試期間價格為臨時價格。"}',
    series: "MiniMax",
  },
  capability: {
    // MiniMax T2A subtitle service: timestamped subtitles in sentence/word
    // granularity (word_streaming additionally needs a streaming request, which
    // the sync /v2/audio/speech endpoint does not use — the route rejects it).
    supportsSubtitle: true,
    supportsSubtitleGranularity: ["sentence", "word", "word_streaming"] as const,
    // speech-2.8 interprets inline interjection tags like (laughs)/(breath).
    supportsInterjections: true,
  },
  // MiniMax bills per `usage_characters`. Modelled as token billing where input
  // characters map to prompt tokens, so `inputUsdPerMtok` is USD per **million
  // characters**. User-facing price: $30 / 1M characters.
  pricing: {
    billingMode: "token" as const,
    usdCostPerCall: "0.00000000",
    inputUsdPerMtok: "30.00000000",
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
      // Official MiniMax T2A: POST {baseUrl}/v1/t2a_v2 with `model` in the body.
      provider: "minimax",
      correspondingModelName: "speech-2.8-turbo",
      weight: 100,
      priority: 1,
      enabled: true,
    },
    // Jiekou/Highway relay binding intentionally disabled for now — re-enable by adding:
    //   { provider: "jiekou", sdkType: "minimax" as const,
    //     baseUrl: "https://api.jiekou.ai", correspondingModelName: "speech-2.8-turbo",
    //     weight: 100, priority: 2, enabled: true }
  ],
})
