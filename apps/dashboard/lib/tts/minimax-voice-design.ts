import "server-only"

import type { PlatformModelTemplate } from "@playkit/db"

export const VOICE_DESIGN_PREVIEW_LIMIT = 500
export const VOICE_ACTIVATION_TEXT = "Hello."

export class MiniMaxVoiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message)
    this.name = "MiniMaxVoiceError"
  }
}

export interface MiniMaxVoiceDesignResult {
  voiceId: string
  trialAudioHex: string
  baseResp: {
    statusCode: number
    statusMsg: string
  }
}

interface MiniMaxBaseResp {
  status_code?: number
  status_msg?: string
}

interface MiniMaxVoiceDesignResponse {
  voice_id?: string
  trial_audio?: string
  base_resp?: MiniMaxBaseResp
}

interface MiniMaxT2AResponse {
  data?: { audio?: string }
  extra_info?: { usage_characters?: number; audio_format?: string }
  base_resp?: MiniMaxBaseResp
}

function minimaxBaseUrl(template: PlatformModelTemplate): string {
  const base = (template.base_url || "").replace(/\/+$/, "")
  if (!base) {
    throw new MiniMaxVoiceError("MiniMax provider has no base URL configured")
  }
  return base
}

async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text().catch(() => "")
    throw new MiniMaxVoiceError(
      `MiniMax HTTP ${res.status}: ${text.slice(0, 500)}`,
    )
  }
  return (await res.json()) as T
}

function assertBaseResp(baseResp: MiniMaxBaseResp | undefined, label: string) {
  const statusCode = baseResp?.status_code ?? 0
  if (statusCode !== 0) {
    throw new MiniMaxVoiceError(
      `${label} failed (${statusCode}): ${baseResp?.status_msg ?? "unknown"}`,
      statusCode,
    )
  }
}

export function minimaxVoiceErrorMessage(error: unknown): string {
  if (!(error instanceof MiniMaxVoiceError)) return "MiniMax request failed"
  switch (error.statusCode) {
    case 1004:
      return "MiniMax authentication failed. Check the minimax provider key."
    case 1008:
      return "MiniMax account balance is insufficient."
    case 1002:
    case 1039:
      return "MiniMax rate limit was reached. Try again later."
    case 2013:
      return "MiniMax rejected the input format. Check the prompt and preview text."
    default:
      return error.message
  }
}

export async function designMiniMaxVoice(args: {
  template: PlatformModelTemplate
  apiKey: string
  prompt: string
  previewText: string
  aigcWatermark?: boolean
}): Promise<MiniMaxVoiceDesignResult> {
  const res = await fetch(`${minimaxBaseUrl(args.template)}/v1/voice_design`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${args.apiKey}`,
    },
    body: JSON.stringify({
      prompt: args.prompt,
      preview_text: args.previewText,
      aigc_watermark: args.aigcWatermark ?? false,
    }),
  })

  const json = await readJson<MiniMaxVoiceDesignResponse>(res)
  assertBaseResp(json.base_resp, "MiniMax voice design")

  if (!json.voice_id || !json.trial_audio) {
    throw new MiniMaxVoiceError("MiniMax voice design returned incomplete data")
  }

  return {
    voiceId: json.voice_id,
    trialAudioHex: json.trial_audio,
    baseResp: {
      statusCode: json.base_resp?.status_code ?? 0,
      statusMsg: json.base_resp?.status_msg ?? "",
    },
  }
}

export async function activateMiniMaxVoice(args: {
  template: PlatformModelTemplate
  apiKey: string
  voiceId: string
  text?: string
}): Promise<{ usageCharacters: number; audioFormat: string }> {
  const text = args.text ?? VOICE_ACTIVATION_TEXT
  const res = await fetch(`${minimaxBaseUrl(args.template)}/v1/t2a_v2`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${args.apiKey}`,
    },
    body: JSON.stringify({
      model: args.template.corresponding_model_name,
      text,
      stream: false,
      output_format: "hex",
      voice_setting: { voice_id: args.voiceId },
      audio_setting: {
        format: "mp3",
        sample_rate: 32000,
        bitrate: 128000,
        channel: 1,
      },
    }),
  })

  const json = await readJson<MiniMaxT2AResponse>(res)
  assertBaseResp(json.base_resp, "MiniMax voice activation")

  if (!json.data?.audio) {
    throw new MiniMaxVoiceError("MiniMax voice activation returned no audio")
  }

  return {
    usageCharacters: json.extra_info?.usage_characters ?? text.length,
    audioFormat: json.extra_info?.audio_format ?? "mp3",
  }
}
