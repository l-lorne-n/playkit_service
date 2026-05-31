import { defineProvider } from "../define"

export default defineProvider({
  id: "deepseek",
  displayName: "DeepSeek",
  sdkType: "deepseek" as const,
  baseUrl: "",
  keyRef: "deepseek:*",
})
