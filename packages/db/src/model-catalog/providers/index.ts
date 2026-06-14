/**
 * Provider barrel — hand-maintained.
 *
 * The legacy DB-based generator (generate-catalog) has been removed; the
 * catalog is code-as-source-of-truth. When you add a `providers/*.ts` file,
 * register it here (import + ALL_PROVIDERS entry), kept alphabetical.
 */
import type { ProviderDefinition } from "../define"

import ai302 from "./302ai"
import anthropic from "./anthropic"
import deepseek from "./deepseek"
import gateway from "./gateway"
import google from "./google"
import jiekou from "./jiekou"
import minimax from "./minimax"
import openai from "./openai"
import replicate from "./replicate"
import tripo from "./tripo"
import v36 from "./v36"

export const ALL_PROVIDERS: readonly ProviderDefinition[] = [
  ai302,
  anthropic,
  deepseek,
  gateway,
  google,
  jiekou,
  minimax,
  openai,
  replicate,
  tripo,
  v36,
]
