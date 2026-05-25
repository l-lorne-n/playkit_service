import { defineProvider } from "../define"

export default defineProvider({
  id: "v36",
  displayName: "V36",
  sdkType: "openai-compatible" as const,
  baseUrl: "https://api.vveai.com/v1/",
  keyRef: "v36:primary",
})
