import type { TtsVoice } from "@playkit/db"

export function cleanString(value: unknown, maxLength?: number): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return maxLength ? trimmed.slice(0, maxLength) : trimmed
}

export function hexToBase64(hex: string | null | undefined): string | null {
  if (!hex) return null
  try {
    return Buffer.from(hex, "hex").toString("base64")
  } catch {
    return null
  }
}

export function serializeTtsVoice<T extends TtsVoice>(voice: T) {
  const { preview_audio_hex, ...rest } = voice
  return {
    ...rest,
    has_preview_audio: Boolean(preview_audio_hex),
  }
}

export function parseDefaultSettings(value: unknown): Record<string, unknown> | null {
  if (value == null) return null
  if (typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}
