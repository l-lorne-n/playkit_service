/**
 * Neutral inline markup → MiniMax-native syntax.
 *
 * We expose the industry-converging neutral forms and translate them to what
 * MiniMax actually understands:
 *   - Pause:        `[pause 1.5s]` or SSML `<break time="1.5s"/>`  →  `<#1.5#>`
 *   - Interjection: `[laughs]` / `[clears throat]` / …             →  `(laughs)` / `(clear-throat)`
 *
 * Bracketed text that is NOT a known tag is **stripped** by default — square
 * brackets are markup, not something a speaker reads aloud. Pass
 * `stripUnknownTags: false` to keep such text verbatim instead.
 *
 * We only hard-fail on two things the caller clearly intended: a malformed pause
 * duration, and a neutral interjection tag on a model that can't do interjections.
 * Raw MiniMax syntax (`(laughs)` / `<#1.5#>`) uses parentheses/angle brackets, so
 * it is never touched here and passes through verbatim.
 */

/** Neutral interjection name (normalized) → MiniMax tag. */
const INTERJECTIONS: Record<string, string> = {
  laughs: "laughs",
  laugh: "laughs",
  chuckle: "chuckle",
  chuckles: "chuckle",
  coughs: "coughs",
  cough: "coughs",
  "clear throat": "clear-throat",
  "clears throat": "clear-throat",
  "clear-throat": "clear-throat",
  groans: "groans",
  groan: "groans",
  breath: "breath",
  breathes: "breath",
  pant: "pant",
  pants: "pant",
  inhale: "inhale",
  inhales: "inhale",
  exhale: "exhale",
  exhales: "exhale",
  gasps: "gasps",
  gasp: "gasps",
  sniffs: "sniffs",
  sniff: "sniffs",
  sighs: "sighs",
  sigh: "sighs",
  snorts: "snorts",
  snort: "snorts",
  burps: "burps",
  burp: "burps",
  "lip smacking": "lip-smacking",
  "lip-smacking": "lip-smacking",
  humming: "humming",
  hums: "humming",
  hissing: "hissing",
  hiss: "hissing",
  emm: "emm",
  sneezes: "sneezes",
  sneeze: "sneezes",
}

const PAUSE_MIN = 0.01
const PAUSE_MAX = 99.99

// `[pause 1.5s]`, `[pause:1.5s]`, `[pause 1.5]`
const PAUSE_BRACKET_RE = /\[pause[:\s]+([0-9]*\.?[0-9]+)\s*s?\]/gi
// SSML `<break time="1.5s"/>`
const PAUSE_BREAK_RE = /<break\s+time=["']?([0-9]*\.?[0-9]+)\s*s["']?\s*\/?>/gi
// `[laughs]`, `[clears throat]` — letters/spaces/hyphens only (no digits, so it
// can't collide with a `[pause 1.5s]`).
const TAG_RE = /\[([a-zA-Z][a-zA-Z \-]*)\]/g

export type MarkupResult =
  | { ok: true; text: string }
  | {
      ok: false
      code: "INVALID_AUDIO_TAG" | "INTERJECTIONS_NOT_SUPPORTED"
      message: string
    }

function toPauseMarker(seconds: string): string | null {
  const n = Number.parseFloat(seconds)
  if (!Number.isFinite(n) || n < PAUSE_MIN || n > PAUSE_MAX) return null
  // MiniMax keeps at most 2 decimals.
  return `<#${Number.parseFloat(n.toFixed(2))}#>`
}

/**
 * Translate neutral markup in `text` to MiniMax syntax.
 * @param allowInterjections whether the target model supports interjection tags.
 * @param stripUnknownTags drop bracketed text that isn't a known tag (default
 *        true); pass false to keep it verbatim and read it literally.
 */
export function translateMarkup(
  text: string,
  opts: { allowInterjections: boolean; stripUnknownTags?: boolean },
): MarkupResult {
  const stripUnknown = opts.stripUnknownTags !== false
  let badPause: string | null = null

  const replacePause = (_m: string, secs: string): string => {
    const marker = toPauseMarker(secs)
    if (marker === null) {
      badPause ??= secs
      return _m
    }
    return marker
  }

  let out = text.replace(PAUSE_BRACKET_RE, replacePause)
  out = out.replace(PAUSE_BREAK_RE, replacePause)
  if (badPause !== null) {
    return {
      ok: false,
      code: "INVALID_AUDIO_TAG",
      message: `Invalid pause duration '${badPause}s' (allowed ${PAUSE_MIN}-${PAUSE_MAX} seconds)`,
    }
  }

  let blockedInterjection: string | null = null
  out = out.replace(TAG_RE, (m, rawName: string) => {
    const key = rawName.trim().toLowerCase().replace(/\s+/g, " ")
    const mm = INTERJECTIONS[key]
    if (!mm) return stripUnknown ? "" : m // unknown tag → strip (default) or keep
    if (!opts.allowInterjections) {
      blockedInterjection ??= key
      return m
    }
    return `(${mm})`
  })

  if (blockedInterjection !== null) {
    return {
      ok: false,
      code: "INTERJECTIONS_NOT_SUPPORTED",
      message: `Interjection tag '[${blockedInterjection}]' is not supported by this model`,
    }
  }

  return { ok: true, text: out }
}
