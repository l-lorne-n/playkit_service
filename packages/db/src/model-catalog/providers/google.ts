import { defineProvider } from "../define"

/**
 * Google (Gemini) first-party. Native @ai-sdk/google protocol. Used as the
 * OFFICIAL binding for Gemini models — normally disabled (we serve via
 * aggregators/gateway), it exists so a studio's own Google key (BYOK) can route
 * Gemini through Google directly. Pool keyRef so a platform pool could exist too.
 */
export default defineProvider({
  id: "google",
  displayName: "Google (Gemini)",
  sdkType: "google" as const,
  baseUrl: "",
  keyRef: "google:*",
})
