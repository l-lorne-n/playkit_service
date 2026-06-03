/**
 * Provider barrel — hand-maintained.
 *
 * The legacy DB-based generator (generate-catalog) has been removed; the
 * catalog is code-as-source-of-truth. When you add a `providers/*.ts` file,
 * register it here (import + ALL_PROVIDERS entry), kept alphabetical.
 */
import type { ProviderDefinition } from "../define"

import ai302_tripo from "./ai302-tripo"
import deepseek from "./deepseek"
import gateway from "./gateway"
import highway_anthropic from "./highway-anthropic"
import highway_gemini from "./highway-gemini"
import jiekou from "./jiekou"
import jiekou_minimax from "./jiekou-minimax"
import minimax from "./minimax"
import replicate from "./replicate"
import tripo from "./tripo"
import v36 from "./v36"

export const ALL_PROVIDERS: readonly ProviderDefinition[] = [
  ai302_tripo,
  deepseek,
  gateway,
  highway_anthropic,
  highway_gemini,
  jiekou,
  jiekou_minimax,
  minimax,
  replicate,
  tripo,
  v36,
]
