import { defineProvider } from "../define"

/**
 * Jiekou.AI relay for MiniMax TTS. Distinct from the `jiekou` provider (which
 * is openai-compatible at `/openai`): the MiniMax relay is MiniMax-shaped and
 * lives at `${baseUrl}/v3/minimax-{model}` — the model id rides in the path,
 * not the body. Same upstream account as `jiekou`, but it carries its own
 * provider id so the key pool and sdkType routing stay unambiguous.
 */
export default defineProvider({
  id: "jiekou-minimax",
  displayName: "Jiekou.AI (MiniMax relay)",
  sdkType: "minimax" as const,
  baseUrl: "https://api.jiekou.ai",
  keyRef: "jiekou-minimax:primary",
})
