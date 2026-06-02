/**
 * Model-scoped TTS voice validation.
 *
 * Voice catalogs follow the *model*, not the endpoint: each TTS model exposes
 * its own set of valid system voices. Today every MiniMax model shares one
 * published catalog (`@playkit/common/minimax-voices`), so we key off the
 * MiniMax provider channels; when another TTS family lands with a different
 * catalog, branch on its provider/model here.
 *
 * Forward-compat — custom voices: voice cloning is a likely future feature.
 * Cloned voices carry user-defined ids that will never appear in a system
 * catalog, so they must NOT be rejected once that ships. The resolver therefore
 * takes an explicit `customVoiceIds` allow-list (the set registered for the
 * caller, e.g. per game/token). It is empty today; wire it through from the
 * request context when custom voices exist, and no validation change is needed.
 */

import type { PlatformModelTemplate } from "@playkit/db"
import { isValidMiniMaxVoiceId } from "@playkit/common/minimax-voices"

/** Provider channels served by the MiniMax T2A adapter. */
const MINIMAX_PROVIDERS = new Set(["minimax", "jiekou-minimax"])

export interface VoiceValidationResult {
  valid: boolean
  /** The offending voice id, present only when `valid` is false. */
  voiceId?: string
}

/**
 * Validate a requested voice id against the catalog for the given model.
 *
 * Returns `{ valid: true }` (un-gated) when:
 *   - no voice was requested (the model default is always valid),
 *   - the id is in the caller's registered custom-voice allow-list, or
 *   - the model belongs to a TTS family we have no catalog for.
 */
export function validateTtsVoice(
  template: PlatformModelTemplate | null | undefined,
  voiceId: string | undefined,
  customVoiceIds: ReadonlyArray<string> = [],
): VoiceValidationResult {
  if (!voiceId) return { valid: true }

  // Custom/cloned voices bypass the system catalog (see module note).
  if (customVoiceIds.includes(voiceId)) return { valid: true }

  const provider = template?.provider ?? ""
  if (MINIMAX_PROVIDERS.has(provider)) {
    return isValidMiniMaxVoiceId(voiceId)
      ? { valid: true }
      : { valid: false, voiceId }
  }

  // Unknown TTS family — no catalog to validate against, so don't gate it.
  return { valid: true }
}

export interface VoiceMixEntry {
  voice: string
  weight: number
}

export interface VoiceMixValidationResult {
  valid: boolean
  /** Human-readable reason, present only when `valid` is false. */
  reason?: string
}

/** MiniMax mixes up to 4 voices; each weight is an integer in [1, 100]. */
const MAX_MIX = 4

/**
 * Validate a `voice_mix` array: 1–4 entries, each a valid voice (same catalog
 * rules as `validateTtsVoice`) with an integer weight 1–100. Like the single
 * voice path, unknown-family models are not gated.
 */
export function validateVoiceMix(
  template: PlatformModelTemplate | null | undefined,
  mix: VoiceMixEntry[],
  customVoiceIds: ReadonlyArray<string> = [],
): VoiceMixValidationResult {
  if (!Array.isArray(mix) || mix.length === 0) {
    return { valid: false, reason: "voice_mix must have 1–4 entries" }
  }
  if (mix.length > MAX_MIX) {
    return { valid: false, reason: `voice_mix supports at most ${MAX_MIX} voices` }
  }
  for (const entry of mix) {
    if (!entry || typeof entry.voice !== "string" || !entry.voice) {
      return { valid: false, reason: "each voice_mix entry needs a 'voice' id" }
    }
    if (
      typeof entry.weight !== "number" ||
      !Number.isInteger(entry.weight) ||
      entry.weight < 1 ||
      entry.weight > 100
    ) {
      return {
        valid: false,
        reason: `voice_mix weight for '${entry.voice}' must be an integer 1–100`,
      }
    }
    const voiceCheck = validateTtsVoice(template, entry.voice, customVoiceIds)
    if (!voiceCheck.valid) {
      return { valid: false, reason: `voice '${entry.voice}' is not a supported system voice` }
    }
  }
  return { valid: true }
}
