import { defineProvider } from "../define"

/**
 * Anthropic (Claude) first-party. Native @ai-sdk/anthropic protocol. Used as the
 * OFFICIAL binding for Claude models — normally disabled (we serve via
 * aggregators/gateway), it exists so a studio's own Anthropic key (BYOK) can
 * route Claude through Anthropic directly.
 */
export default defineProvider({
  id: "anthropic",
  displayName: "Anthropic (Claude)",
  sdkType: "anthropic" as const,
  baseUrl: "",
  keyRef: "anthropic:*",
})
