import { defineProvider } from "../define"

export default defineProvider({
  id: "minimax",
  displayName: "MiniMax",
  sdkType: "minimax" as const,
  // Official T2A endpoint lives at `${baseUrl}/v1/t2a_v2`. Backup host is
  // api-bj.minimaxi.com; swap here if the primary degrades.
  baseUrl: "https://api.minimaxi.com",
  keyRef: "minimax:primary",
})
