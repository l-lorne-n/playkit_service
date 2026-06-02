/**
 * Neutral `output_format` string → MiniMax `audio_setting`.
 *
 * Adopts ElevenLabs' `{codec}_{sample_rate}_{bitrate_kbps}` convention and maps
 * it onto MiniMax's real format/sample_rate/bitrate matrix. Examples:
 *   "mp3"            → { format: "mp3", sample_rate: 32000, bitrate: 128000 }
 *   "mp3_44100_128"  → { format: "mp3", sample_rate: 44100, bitrate: 128000 }
 *   "pcm_24000"      → { format: "pcm", sample_rate: 24000 }
 *   "wav"            → { format: "wav", sample_rate: 32000 }
 *
 * Bitrate (kbps in the string, bps to MiniMax) is mp3-only — MiniMax ignores it
 * for other codecs, so we reject a bitrate token on non-mp3 to fail loud rather
 * than silently drop it. Anything exotic (pcmu_raw, force_cbr, channel=2…) goes
 * through `provider_options`, not here.
 */

/** Codecs we expose neutrally (a subset of MiniMax's full list). */
const FORMATS = new Set(["mp3", "pcm", "wav", "flac", "opus"])
/** MiniMax's supported sample rates (Hz). */
const SAMPLE_RATES = new Set([8000, 16000, 22050, 24000, 32000, 44100])
/** MiniMax's supported mp3 bitrates (kbps in the string). */
const BITRATES_KBPS = new Set([32, 64, 128, 256])

const DEFAULT_SAMPLE_RATE = 32000
const DEFAULT_MP3_BITRATE_BPS = 128000

export interface ParsedOutputFormat {
  format: string
  sample_rate: number
  /** Present only for mp3. */
  bitrate?: number
}

export type OutputFormatResult =
  | { ok: true; audioSetting: ParsedOutputFormat }
  | { ok: false; message: string }

/** A few valid examples to surface in error messages. */
export const OUTPUT_FORMAT_EXAMPLES = [
  "mp3",
  "mp3_44100_128",
  "pcm_24000",
  "wav",
  "flac_44100",
  "opus_24000",
]

function fail(message: string): OutputFormatResult {
  return {
    ok: false,
    message: `${message}. Examples: ${OUTPUT_FORMAT_EXAMPLES.join(", ")}`,
  }
}

/**
 * Parse + validate an `output_format` string. Returns the MiniMax `audio_setting`
 * fragment on success, or a human-readable reason on failure.
 */
export function parseOutputFormat(input: string): OutputFormatResult {
  const raw = input.trim().toLowerCase()
  if (!raw) return fail("output_format is empty")

  const parts = raw.split("_")
  const format = parts[0]
  if (!FORMATS.has(format)) {
    return fail(`unsupported codec '${format}' (use ${[...FORMATS].join("/")})`)
  }

  // Codec only → defaults.
  if (parts.length === 1) {
    return {
      ok: true,
      audioSetting:
        format === "mp3"
          ? { format, sample_rate: DEFAULT_SAMPLE_RATE, bitrate: DEFAULT_MP3_BITRATE_BPS }
          : { format, sample_rate: DEFAULT_SAMPLE_RATE },
    }
  }

  const sampleRate = Number(parts[1])
  if (!Number.isInteger(sampleRate) || !SAMPLE_RATES.has(sampleRate)) {
    return fail(
      `invalid sample rate '${parts[1]}' (allowed: ${[...SAMPLE_RATES].join(", ")})`,
    )
  }

  if (parts.length === 2) {
    return {
      ok: true,
      audioSetting:
        format === "mp3"
          ? { format, sample_rate: sampleRate, bitrate: DEFAULT_MP3_BITRATE_BPS }
          : { format, sample_rate: sampleRate },
    }
  }

  if (parts.length === 3) {
    if (format !== "mp3") {
      return fail(`bitrate is only valid for mp3, not '${format}'`)
    }
    const bitrateKbps = Number(parts[2])
    if (!Number.isInteger(bitrateKbps) || !BITRATES_KBPS.has(bitrateKbps)) {
      return fail(
        `invalid mp3 bitrate '${parts[2]}' kbps (allowed: ${[...BITRATES_KBPS].join(", ")})`,
      )
    }
    return {
      ok: true,
      audioSetting: { format, sample_rate: sampleRate, bitrate: bitrateKbps * 1000 },
    }
  }

  return fail(`too many segments in '${raw}'`)
}
