import { defineProvider } from "../define"

export default defineProvider({
  id: "jiekou",
  displayName: "Jiekou.AI",
  sdkType: "openai-compatible" as const,
  baseUrl: "https://api.jiekou.ai/openai",
  keyRef: "jiekou:primary",
})
