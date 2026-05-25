import { defineProvider } from "../define"

export default defineProvider({
  id: "gateway",
  displayName: "Vercel AI Gateway",
  sdkType: "gateway" as const,
  baseUrl: "",
  keyRef: "gateway:primary",
})
