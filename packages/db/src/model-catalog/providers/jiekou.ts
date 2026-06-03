import { defineProvider } from "../define"

/**
 * Jiekou.AI — also branded as "Highway" (api.highwayapi.ai). Same platform,
 * same account, same API key. The two domain names expose different protocol
 * endpoints:
 *   - api.jiekou.ai/openai      → OpenAI-compatible (this provider's default)
 *   - api.highwayapi.ai/anthropic/v1 → Anthropic native  (binding-level sdkType + baseUrl override)
 *   - api.highwayapi.ai/gemini/v1    → Google Gemini native (binding-level sdkType + baseUrl override)
 *
 * This provider carries no sdkType of its own because it is an aggregator:
 * each binding specifies the sdkType (and baseUrl override) it needs.
 * The default baseUrl here covers the common OpenAI-compatible case.
 */
export default defineProvider({
  id: "jiekou",
  displayName: "Jiekou.AI / Highway",
  baseUrl: "https://api.jiekou.ai/openai",
  keyRef: "jiekou:primary",
})
