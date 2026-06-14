import { defineProvider } from "../define"

/**
 * OpenAI first-party. Native @ai-sdk/openai protocol. Used as the OFFICIAL
 * binding for GPT models — normally disabled (we serve via aggregators/gateway),
 * it exists so a studio's own OpenAI key (BYOK) can route GPT through OpenAI
 * directly.
 */
export default defineProvider({
  id: "openai",
  displayName: "OpenAI",
  sdkType: "openai" as const,
  baseUrl: "",
  keyRef: "openai:*",
})
