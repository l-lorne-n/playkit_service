/**
 * SDK-facing default model ids.
 *
 * Stable virtual ids the SDK exposes for "give me the current best chat /
 * image / transcription / … model" use cases. Each entry pins one virtual id
 * to a concrete catalog model; changing the backing pick is a git edit here,
 * not a DB write or an admin click.
 *
 *     virtual id  ──►  current backing model
 *
 * Distinct from `BUILTIN_REROUTES` (retired ids → live replacement). Same
 * resolution mechanism in the routing table (both seed `rawReroutes` before
 * the DB overlay), but the semantics differ:
 *
 *   - BUILTIN_REROUTES sources are dead ids kept alive for compatibility.
 *   - DEFAULT_MODELS sources are PUBLIC ids designed to evolve over time as
 *     newer / better models land — bumping the target is the expected flow.
 *
 * Target MUST be a live catalog model name (or another reroute source).
 */
export const DEFAULT_MODELS: Readonly<Record<string, string>> = {
  "default-3d-model": "tripo-v3",
  "default-chat": "gemini-2.5-pro",
  "default-chat-fast": "gemini-2.5-flash",
  "default-image": "flux-1-schnell",
  "default-image-multimodal": "nano-banana",
  "default-transcription-model": "whisper-large",
  "default-tts-model": "minimax-speech-2.8-turbo",
}

/**
 * UX copy for each SDK-facing default id, surfaced in the dashboard model
 * card. Distinct from the backing model's own description — these explain
 * what the *default* picks for (writing tone, latency profile, etc.), not
 * the underlying model's marketing copy.
 *
 * Keep an entry for every id in `DEFAULT_MODELS` above.
 */
export const DEFAULT_MODEL_DESCRIPTIONS: Readonly<
  Record<string, Readonly<Record<string, string>>>
> = {
  "default-chat": {
    "zh-CN":
      "写作、角色扮演、推理和逻辑能力兼具的通用文本模型，由 PlayKit 基于当前模型市场情况进行推荐。",
    "zh-TW":
      "寫作、角色扮演、推理和邏輯能力兼具的通用文本模型，由 PlayKit 基於當前模型市場情況進行推薦。",
    en: "A balanced general-purpose chat model strong at writing, role-play, reasoning, and logic. Recommended by PlayKit based on the current model landscape.",
  },
  "default-chat-fast": {
    "zh-CN":
      "响应迅速、成本低廉的通用文本模型，适合需要快速回复的高频对话场景，由 PlayKit 基于当前模型市场情况进行推荐。",
    "zh-TW":
      "響應迅速、成本低廉的通用文本模型，適合需要快速回覆的高頻對話場景，由 PlayKit 基於當前模型市場情況進行推薦。",
    en: "A low-latency, low-cost chat model picked for high-throughput conversational use cases. Recommended by PlayKit based on the current model landscape.",
  },
  "default-image": {
    "zh-CN":
      "文本到图片的默认生成模型，画面质量与生成速度兼顾，由 PlayKit 基于当前模型市场情况进行推荐。",
    "zh-TW":
      "文本到圖片的預設生成模型，畫面品質與生成速度兼顧，由 PlayKit 基於當前模型市場情況進行推薦。",
    en: "Default text-to-image generation model, balancing quality and speed. Recommended by PlayKit based on the current model landscape.",
  },
  "default-image-multimodal": {
    "zh-CN":
      "支持图片输入与编辑的多模态图像模型，适合修改、续画、风格迁移等场景，由 PlayKit 基于当前模型市场情况进行推荐。",
    "zh-TW":
      "支援圖片輸入與編輯的多模態影像模型，適合修改、續畫、風格遷移等場景，由 PlayKit 基於當前模型市場情況進行推薦。",
    en: "Multimodal image model supporting image input and editing — good for revision, continuation, and style transfer. Recommended by PlayKit based on the current model landscape.",
  },
  "default-transcription-model": {
    "zh-CN":
      "默认语音转文本（ASR）模型，覆盖主流语种与场景，由 PlayKit 基于当前模型市场情况进行推荐。",
    "zh-TW":
      "預設語音轉文本（ASR）模型，覆蓋主流語種與場景，由 PlayKit 基於當前模型市場情況進行推薦。",
    en: "Default speech-to-text (ASR) model with coverage of major languages and use cases. Recommended by PlayKit based on the current model landscape.",
  },
  "default-tts-model": {
    "zh-CN":
      "默认文本转语音（TTS）模型，低延迟、支持多语种与情绪控制，由 PlayKit 基于当前模型市场情况进行推荐。",
    "zh-TW":
      "預設文字轉語音（TTS）模型，低延遲、支援多語種與情緒控制，由 PlayKit 基於當前模型市場情況進行推薦。",
    en: "Default text-to-speech (TTS) model — low latency, multilingual, with emotion control. Recommended by PlayKit based on the current model landscape.",
  },
  "default-3d-model": {
    "zh-CN":
      "默认 3D 资产生成模型，适合快速生成游戏内可用的网格与纹理，由 PlayKit 基于当前模型市场情况进行推荐。",
    "zh-TW":
      "預設 3D 資產生成模型，適合快速生成遊戲內可用的網格與紋理，由 PlayKit 基於當前模型市場情況進行推薦。",
    en: "Default 3D asset generation model, suited to producing in-game-ready meshes and textures quickly. Recommended by PlayKit based on the current model landscape.",
  },
}
