import { defineModel } from "../define"

export default defineModel({
  modelName: "tripo-v3",
  modelType: "3d" as const,
  display: {
    description: "{\"zh-CN\":\"Tripo3D 的 3D 生成模型，支持由文本、图片或手绘生成 3D 模型，输出带 PBR 材质，并提供自动绑骨（T-Pose）与部件拆分等面向生产的能力；标准模式拓扑干净，适合游戏资产与实时渲染。\",\"en\":\"Tripo3D's 3D-generation model — turns text, images, or sketches into 3D models with PBR-ready textures, plus production features like auto-rigging (T-pose) and part segmentation. Its Standard mode produces clean topology suited to game assets and real-time rendering.\",\"zh-TW\":\"Tripo3D 的 3D 生成模型，支援由文字、圖片或手繪生成 3D 模型，輸出帶 PBR 材質，並提供自動綁骨（T-Pose）與部件拆分等面向生產的能力；標準模式拓撲乾淨，適合遊戲資產與即時渲染。\"}",
    icon: "tripo",
    series: "Tripo",
    speed: 1,
  },
  capability: {
  },
  pricing: {
    billingMode: "call" as const,
    usdCostPerCall: "0.30000000",
    inputUsdPerMtok: "0.00200000",
    outputUsdPerMtok: "0.01000000",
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
      // 302.ai aggregator platform; the Tripo3D protocol + service path live on
      // the binding (provider carries no sdkType). Tripo has its own client
      // (not an AI-SDK type), dispatched by the 3D provider factory.
      provider: "302ai",
      sdkType: "tripo" as const,
      baseUrl: "https://api.302.ai/tripo3d/v2/openapi",
      correspondingModelName: "v3.0-20250812",
      weight: 100,
      enabled: true,
    },
  ],
})
