/**
 * Model barrel — auto-managed.
 *
 * The contents between `generated:start` and `generated:end` are rewritten by
 * the catalog generator (sub-agent 1-B's job). Do not hand-edit between those
 * markers; add hand-authored helpers OUTSIDE the block instead.
 */
import type { CatalogModel } from "../define"

// generated:start
import claude_opus_4_5 from "./claude-opus-4.5"
import claude_sonnet_4_5 from "./claude-sonnet-4.5"
import deepseek_v4_flash from "./deepseek-v4-flash"
import deepseek_v4_pro from "./deepseek-v4-pro"
import flux_1_schnell from "./flux-1-schnell"
import gemini_2_5_flash from "./gemini-2.5-flash"
import gemini_2_5_pro from "./gemini-2.5-pro"
import gpt_4_1_mini from "./gpt-4.1-mini"
import gpt_5 from "./gpt-5"
import Kolors from "./Kolors"
import minimax_speech_2_8_turbo from "./minimax-speech-2.8-turbo"
import nano_banana from "./nano-banana"
import tripo_v3 from "./tripo-v3"
import whisper_large from "./whisper-large"

export const ALL_MODELS: readonly CatalogModel[] = [
  claude_opus_4_5,
  claude_sonnet_4_5,
  deepseek_v4_flash,
  deepseek_v4_pro,
  flux_1_schnell,
  gemini_2_5_flash,
  gemini_2_5_pro,
  gpt_4_1_mini,
  gpt_5,
  Kolors,
  minimax_speech_2_8_turbo,
  nano_banana,
  tripo_v3,
  whisper_large,
]
// generated:end
