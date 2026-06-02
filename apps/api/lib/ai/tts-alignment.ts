/**
 * MiniMax `subtitle_file` → PlayKit `alignment`.
 *
 * Shape VERIFIED against a real speech-2.8-turbo response (2026-06-02): the
 * downloadable JSON is an array of SEGMENTS (sentences), each with millisecond
 * float timings and char offsets into the input text, plus a nested
 * `timestamped_words` array for word-level timing:
 *
 *   [
 *     {
 *       "text": "Hello world.",
 *       "time_begin": 0.0, "time_end": 725.3,        // ms (float)
 *       "text_begin": 0, "text_end": 12,             // char offsets
 *       "is_final_segment": false,
 *       "timestamped_words": [
 *         { "word": "He", "time_begin": 42.6, "time_end": 170.6,
 *           "word_begin": 0, "word_end": 2 }, ...
 *       ]
 *     }, ...
 *   ]
 *
 * We do NOT mimic ElevenLabs' per-character arrays — we return honest
 * `{ granularity, items:[{text,start_ms,end_ms,text_start?,text_end?}] }` at the
 * requested granularity (words flattened across segments, or one item per
 * segment for `sentence`). Times are rounded to integer milliseconds.
 */

export interface AlignmentItem {
  text: string
  start_ms: number
  end_ms: number
  /** Character offsets into the (translated) input text, when reported. */
  text_start?: number
  text_end?: number
}

export interface Alignment {
  /** "sentence" | "word" — the granularity that was requested. */
  granularity: string
  items: AlignmentItem[]
}

interface MiniMaxWord {
  word?: unknown
  time_begin?: unknown
  time_end?: unknown
  word_begin?: unknown
  word_end?: unknown
}

interface MiniMaxSegment {
  text?: unknown
  time_begin?: unknown
  time_end?: unknown
  text_begin?: unknown
  text_end?: unknown
  timestamped_words?: unknown
}

function ms(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : (v as number)
  return typeof n === "number" && Number.isFinite(n) ? Math.round(n) : null
}

function int(v: unknown): number | undefined {
  const n = typeof v === "string" ? Number(v) : (v as number)
  return typeof n === "number" && Number.isFinite(n) ? n : undefined
}

function wordToItem(w: MiniMaxWord): AlignmentItem | null {
  const start = ms(w.time_begin)
  const end = ms(w.time_end)
  if (start === null || end === null) return null
  return {
    text: String(w.word ?? ""),
    start_ms: start,
    end_ms: end,
    text_start: int(w.word_begin),
    text_end: int(w.word_end),
  }
}

function segToItem(seg: MiniMaxSegment): AlignmentItem | null {
  const start = ms(seg.time_begin)
  const end = ms(seg.time_end)
  if (start === null || end === null) return null
  return {
    text: String(seg.text ?? ""),
    start_ms: start,
    end_ms: end,
    text_start: int(seg.text_begin),
    text_end: int(seg.text_end),
  }
}

/**
 * Normalize a decoded subtitle-file payload into `alignment`. Garbled entries
 * are skipped rather than thrown, so a partial file still yields usable timings.
 * For word granularity with no `timestamped_words` present, falls back to
 * segment-level instead of returning empty.
 */
export function buildAlignment(json: unknown, granularity: string): Alignment {
  const segments: MiniMaxSegment[] = Array.isArray(json) ? json : []
  const wantWords = granularity === "word" || granularity === "word_streaming"
  const items: AlignmentItem[] = []

  for (const seg of segments) {
    if (!seg || typeof seg !== "object") continue
    const words = (seg as MiniMaxSegment).timestamped_words
    if (wantWords && Array.isArray(words)) {
      for (const w of words) {
        if (w && typeof w === "object") {
          const item = wordToItem(w as MiniMaxWord)
          if (item) items.push(item)
        }
      }
    } else {
      const item = segToItem(seg as MiniMaxSegment)
      if (item) items.push(item)
    }
  }

  // Word granularity requested but the file carried no word timings → don't
  // return empty; degrade to segment-level.
  if (wantWords && items.length === 0) {
    for (const seg of segments) {
      if (!seg || typeof seg !== "object") continue
      const item = segToItem(seg as MiniMaxSegment)
      if (item) items.push(item)
    }
  }

  return { granularity, items }
}

/**
 * Fetch the MiniMax subtitle file and normalize it. Returns `null` (alignment
 * omitted from the response) on any transport/parse error rather than failing
 * the whole synthesis — the audio is already produced.
 */
export async function fetchAndBuildAlignment(
  url: string,
  granularity: string,
  signal?: AbortSignal,
): Promise<Alignment | null> {
  try {
    const res = await fetch(url, { signal })
    if (!res.ok) return null
    const json = await res.json()
    return buildAlignment(json, granularity)
  } catch (err) {
    console.error("[TTS] failed to fetch/parse subtitle_file:", err)
    return null
  }
}
