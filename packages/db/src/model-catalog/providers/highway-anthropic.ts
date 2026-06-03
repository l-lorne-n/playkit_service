import { defineProvider } from "../define"

/**
 * Highway (api.highwayapi.ai — Jiekou.AI's new domain) via Anthropic's NATIVE
 * `/v1/messages` protocol. Lets Claude carry native extended-thinking params
 * (`providerOptions.anthropic.thinking`) that an OpenAI-compatible shim can't.
 * Served by `@ai-sdk/anthropic` (`createAnthropic`), which appends `/messages`
 * to baseUrl and authenticates with `x-api-key`. Reuses the Jiekou key.
 */
export default defineProvider({
  id: "highway-anthropic",
  displayName: "Highway (Anthropic native)",
  sdkType: "anthropic" as const,
  baseUrl: "https://api.highwayapi.ai/anthropic/v1",
  keyRef: "jiekou:primary",
})
