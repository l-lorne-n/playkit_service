/**
 * MiniMax T2A (text-to-speech) adapter.
 *
 * MiniMax's synthesis API is NOT OpenAI-shaped, so it does not go through the
 * Vercel AI SDK like chat/image/transcription. This is a thin raw-fetch client.
 *
 * Two provider channels share this adapter, distinguished by the catalog
 * provider id on the template:
 *
 *   - `minimax`         → official, `POST {baseUrl}/v1/t2a_v2`, model in body.
 *   - `jiekou-minimax`  → Jiekou relay, `POST {baseUrl}/v3/minimax-{model}`,
 *                         model rides in the URL path (body carries no `model`),
 *                         plus a `continuous_sound` flag.
 *
 * The request body is otherwise identical between the two channels.
 */

import type { PlatformModelTemplate } from "@playkit/db"

/** Default system voice when the caller does not specify one. */
const DEFAULT_VOICE_ID = "male-qn-qingse"

export interface MiniMaxTtsParams {
  /** Text to synthesize (required). */
  text: string
  /** System / cloned voice id. */
  voiceId?: string
  /** audio_setting fragment (format/sample_rate/bitrate from output_format). */
  audioSetting?: Record<string, unknown>
  /** e.g. "auto" | "Chinese" | "English" — small-language boost hint. */
  languageBoost?: string
  /** Convenience knobs folded into voice_setting when present. */
  emotion?: string
  speed?: number
  vol?: number
  pitch?: number
  /** Enable MiniMax's subtitle service (returns a timestamped subtitle file). */
  subtitleEnable?: boolean
  /** Subtitle granularity: "sentence" | "word" | "word_streaming". */
  subtitleType?: string
  /**
   * Voice mixing. When set, MiniMax mixes these voices (≤4, weights 1-100) and
   * `voice_id` is sent empty. Maps to MiniMax `timbre_weights`.
   */
  timbreWeights?: Array<{ voice_id: string; weight: number }>
  /**
   * Escape hatch: extra top-level MiniMax fields not modeled by the neutral
   * contract (e.g. `voice_modify`, `pronunciation_dict`, `latex_read`). Spread
   * at the top level BEFORE the managed fields, so it can add unmanaged keys but
   * never clobber `text`/`model`/`stream`/`voice_setting`/`audio_setting`.
   */
  providerOptions?: Record<string, unknown>
}

export interface MiniMaxTtsResult {
  /** Decoded audio bytes. */
  audio: Uint8Array
  /** Container format reported by MiniMax (mp3 | pcm | flac | ...). */
  audioFormat: string
  /** Billed character count (MiniMax `usage_characters`). */
  usageCharacters: number
  audioLengthMs: number | null
  sampleRate: number | null
  bitrate: number | null
  /** Subtitle download URL when subtitles were requested; else null. */
  subtitleFile: string | null
}

interface MiniMaxT2AResponse {
  data?: { audio?: string; status?: number; subtitle_file?: string }
  extra_info?: {
    audio_length?: number
    audio_sample_rate?: number
    audio_size?: number
    bitrate?: number
    usage_characters?: number
    audio_format?: string
  }
  base_resp?: { status_code?: number; status_msg?: string }
}

/** Decode a hex string into bytes. Throws on malformed input. */
function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim()
  if (clean.length % 2 !== 0) {
    throw new Error("MiniMax T2A: audio hex has odd length")
  }
  const out = new Uint8Array(clean.length / 2)
  for (let i = 0; i < out.length; i++) {
    const byte = Number.parseInt(clean.substr(i * 2, 2), 16)
    if (Number.isNaN(byte)) {
      throw new Error("MiniMax T2A: audio hex contains non-hex characters")
    }
    out[i] = byte
  }
  return out
}

/** Map a MiniMax audio format to an HTTP Content-Type. */
export function ttsContentType(format: string): string {
  switch (format) {
    case "mp3":
      return "audio/mpeg"
    case "wav":
    case "pcmu_wav":
      return "audio/wav"
    case "flac":
      return "audio/flac"
    case "opus":
      return "audio/opus"
    case "pcm":
    case "pcmu_raw":
      return "audio/basic"
    default:
      return "application/octet-stream"
  }
}

/**
 * Synthesize speech via MiniMax T2A. Returns decoded audio bytes plus the
 * billed character count. Throws on transport or upstream errors so the caller
 * can fail over to the next provider binding.
 */
export async function synthesizeSpeechMiniMax(
  template: PlatformModelTemplate,
  apiKey: string,
  params: MiniMaxTtsParams,
  signal?: AbortSignal,
): Promise<MiniMaxTtsResult> {
  const base = (template.base_url || "").replace(/\/+$/, "")
  if (!base) {
    throw new Error(
      `MiniMax T2A: provider '${template.provider}' has no base_url configured`,
    )
  }
  const modelId = template.corresponding_model_name
  const isRelay = template.provider === "jiekou-minimax"

  // Voice mixing (timbre_weights) requires an empty voice_id per MiniMax.
  const mixing = !!params.timbreWeights && params.timbreWeights.length > 0

  const voiceSetting: Record<string, unknown> = {
    voice_id: mixing ? "" : (params.voiceId ?? DEFAULT_VOICE_ID),
    ...(params.speed != null ? { speed: params.speed } : {}),
    ...(params.vol != null ? { vol: params.vol } : {}),
    ...(params.pitch != null ? { pitch: params.pitch } : {}),
    ...(params.emotion ? { emotion: params.emotion } : {}),
  }

  const audioSetting: Record<string, unknown> = {
    format: "mp3",
    sample_rate: 32000,
    bitrate: 128000,
    channel: 1,
    ...(params.audioSetting ?? {}),
  }

  const body: Record<string, unknown> = {
    // Unmodeled passthrough first, so managed fields below always win.
    ...(params.providerOptions ?? {}),
    text: params.text,
    stream: false,
    output_format: "hex",
    voice_setting: voiceSetting,
    audio_setting: audioSetting,
  }
  if (mixing) body.timbre_weights = params.timbreWeights
  if (params.languageBoost) body.language_boost = params.languageBoost
  if (params.subtitleEnable) {
    body.subtitle_enable = true
    if (params.subtitleType) body.subtitle_type = params.subtitleType
  }

  let url: string
  if (isRelay) {
    url = `${base}/v3/minimax-${modelId}`
    body.continuous_sound = false
  } else {
    url = `${base}/v1/t2a_v2`
    body.model = modelId
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  })

  if (!res.ok) {
    const text = await res.text().catch(() => "")
    throw new Error(`MiniMax T2A HTTP ${res.status}: ${text.slice(0, 500)}`)
  }

  const json = (await res.json()) as MiniMaxT2AResponse
  const statusCode = json?.base_resp?.status_code
  if (statusCode != null && statusCode !== 0) {
    throw new Error(
      `MiniMax T2A error ${statusCode}: ${json?.base_resp?.status_msg ?? "unknown"}`,
    )
  }

  const hex = json?.data?.audio
  if (!hex) {
    throw new Error("MiniMax T2A returned no audio data")
  }

  const extra = json.extra_info ?? {}
  return {
    audio: hexToBytes(hex),
    audioFormat:
      extra.audio_format ?? (audioSetting.format as string) ?? "mp3",
    usageCharacters: extra.usage_characters ?? params.text.length,
    audioLengthMs: extra.audio_length ?? null,
    sampleRate: extra.audio_sample_rate ?? null,
    bitrate: extra.bitrate ?? null,
    subtitleFile: json.data?.subtitle_file ?? null,
  }
}
