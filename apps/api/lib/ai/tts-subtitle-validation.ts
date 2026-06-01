/**
 * Model-scoped TTS subtitle validation.
 *
 * Subtitle capability follows the model: each TTS model declares whether it can
 * emit timestamp subtitles (`supports_subtitle`) and at which granularities
 * (`supports_subtitle_granularity`). The catalog states the model's full truth;
 * the *serving path* may be narrower — `word_streaming` only works on a
 * streaming request, so a synchronous endpoint must reject it even when the
 * model lists it (the same model-truth-vs-serving-path split used for voices).
 */

import type { PlatformModelTemplate } from "@playkit/db"

export interface SubtitleValidationResult {
  valid: boolean
  /** Present when invalid: what was asked for and what is actually usable. */
  detail?: { requested?: string; supported?: string[] }
  /** Normalized granularity to send upstream when valid and enabled. */
  subtitleType?: string
}

/**
 * Validate a subtitle request against the model's declared capability and the
 * serving path. Returns `{ valid: true }` (no-op) when subtitles weren't asked
 * for. When enabled, rejects if the model can't emit subtitles or the requested
 * granularity isn't usable on this path.
 */
export function validateTtsSubtitle(
  template: PlatformModelTemplate | null | undefined,
  subtitleEnable: boolean,
  requestedType: string | undefined,
  opts: { streaming: boolean },
): SubtitleValidationResult {
  if (!subtitleEnable) return { valid: true }

  if (!template?.supports_subtitle) {
    return { valid: false, detail: { requested: requestedType } }
  }

  const type = requestedType ?? "sentence"
  const declared = template.supports_subtitle_granularity ?? ["sentence"]
  // `word_streaming` needs a streaming request path; drop it on sync paths.
  const usable = declared.filter((g) => opts.streaming || g !== "word_streaming")

  if (!usable.includes(type)) {
    return { valid: false, detail: { requested: type, supported: usable } }
  }

  return { valid: true, subtitleType: type }
}
