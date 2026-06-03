import { defineProvider } from "../define"

/**
 * 302.ai — aggregator platform (api.302.ai). One account, one API key, many
 * sub-services exposed at different base paths:
 *   - api.302.ai/v1                 → OpenAI-compatible LLMs (future bindings)
 *   - api.302.ai/tripo3d/v2/openapi → Tripo3D 3D-generation (binding-level sdkType + baseUrl override)
 *
 * Carries no sdkType of its own because it is an aggregator: each binding
 * declares the sdkType (and baseUrl override) it needs — exactly like jiekou.
 * The default baseUrl is the bare platform root; every binding overrides it
 * with its service path today.
 */
export default defineProvider({
  id: "302ai",
  displayName: "302.ai",
  baseUrl: "https://api.302.ai",
  keyRef: "302ai:primary",
})
