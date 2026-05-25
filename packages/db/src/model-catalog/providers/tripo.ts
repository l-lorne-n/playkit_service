import { defineProvider } from "../define"

export default defineProvider({
  id: "tripo",
  displayName: "Tripo3D",
  sdkType: "tripo" as const,
  baseUrl: "https://api.tripo3d.ai/v2/openapi",
  keyRef: "tripo:primary",
})
