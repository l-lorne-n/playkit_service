import { defineProvider } from "../define"

/**
 * Highway (api.highwayapi.ai — Jiekou.AI's new domain) via Gemini's NATIVE
 * `generateContent` protocol. Lets Gemini carry native thinking params
 * (`providerOptions.google.thinkingConfig` — `thinkingLevel` for 3.x,
 * `thinkingBudget` for 2.5). Served by `@ai-sdk/google`
 * (`createGoogleGenerativeAI`) pointed at the `/gemini/v1` base. Reuses the
 * Jiekou key.
 */
export default defineProvider({
  id: "highway-gemini",
  displayName: "Highway (Gemini native)",
  sdkType: "google" as const,
  baseUrl: "https://api.highwayapi.ai/gemini/v1",
  keyRef: "jiekou:primary",
})
