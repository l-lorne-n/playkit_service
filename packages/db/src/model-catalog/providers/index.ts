/**
 * Provider barrel — auto-managed.
 *
 * The contents between `generated:start` and `generated:end` are rewritten by
 * the catalog generator (sub-agent 1-B's job). Do not hand-edit between those
 * markers; add hand-authored helpers OUTSIDE the block instead.
 */
import type { ProviderDefinition } from "../define"

// generated:start
import deepseek from "./deepseek"
import gateway from "./gateway"
import jiekou from "./jiekou"
import jiekou_minimax from "./jiekou-minimax"
import minimax from "./minimax"
import replicate from "./replicate"
import tripo from "./tripo"
import v36 from "./v36"

export const ALL_PROVIDERS: readonly ProviderDefinition[] = [
  deepseek,
  gateway,
  jiekou,
  jiekou_minimax,
  minimax,
  replicate,
  tripo,
  v36,
]
// generated:end
