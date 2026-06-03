import { defineProvider } from "../define"

export default defineProvider({
  id: "302ai-tripo",
  displayName: "302.ai Tripo3D",
  sdkType: "tripo" as const,
  baseUrl: "https://api.302.ai/tripo3d/v2/openapi",
  keyRef: "302ai:primary",
})
