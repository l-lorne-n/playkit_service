import { defineProvider } from "../define"

export default defineProvider({
  id: "replicate",
  displayName: "Replicate",
  sdkType: "replicate" as const,
  baseUrl: "https://api.replicate.com/v1",
  keyRef: "replicate:primary",
})
