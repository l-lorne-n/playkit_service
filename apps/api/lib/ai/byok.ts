/**
 * BYOK serving hook.
 *
 * If a request's studio (game.owner_id) has an active key for a model's OFFICIAL
 * first-party binding provider, build a template for that binding carrying the
 * studio's key. Callers PREPEND it to the failover template list so it is tried
 * first; on any failure the existing failover continues to our normal bindings
 * (decision: BYOK key failure falls back to the platform pool).
 *
 * EXCLUSIVE mode: if the studio marked the key exclusive, that provider's models
 * must run ONLY on the studio key. Callers then use the BYOK template as the SOLE
 * template (no platform fallback) — if the studio key fails, the request fails.
 * `exclusive` is reported alongside the template so callers can drop the pool.
 *
 * Non-BYOK requests pay only a cached Redis lookup (negative-cached), so the
 * common path never touches Postgres. Returns null when BYOK does not apply.
 *
 * DESIGN NOTE — why direct-provider, not Vercel AI Gateway request-scoped BYOK
 * (providerOptions.gateway.byok): the gateway's BYOK credential schema is
 * OpenAI/Anthropic (apiKey), Google = Vertex AI (service-account JSON), Bedrock,
 * Azure. It does NOT accept a plain Google AI Studio key and has NO DeepSeek.
 * Studios bring simple API keys for Google-AI-Studio and DeepSeek, so the gateway
 * path can't cover our provider mix. Routing each model's official first-party
 * binding with the studio key (this file) is the only approach that handles all
 * four (OpenAI / Anthropic / Google-AI-Studio / DeepSeek) — and it mirrors how
 * OpenRouter does per-customer BYOK (customer key first, fall back to shared).
 * Do not "simplify" this into the gateway.
 */
import { getBindingsByModel, projectBinding } from "@playkit/db/model-catalog"
import { getStudioProviderKey } from "@playkit/db"
import type { PlatformModelTemplate } from "@playkit/db"

export type ByokResolution =
  | {
      kind: "use"
      template: PlatformModelTemplate
      /** true = run this model ONLY on the studio key; callers drop the platform pool. */
      exclusive: boolean
    }
  /** An exclusive key exists but is unusable: callers must FAIL, not fall back. */
  | { kind: "blocked" }

/**
 * Resolve the BYOK outcome for a model, or null when BYOK does not apply (no owner,
 * no official binding, or no studio key). `blocked` means an exclusive key exists
 * but cannot be served — callers must fail the request rather than use the pool.
 */
export async function buildByokTemplate(
  modelName: string,
  ownerId: string | null | undefined,
): Promise<ByokResolution | null> {
  if (!ownerId) return null

  const official = getBindingsByModel(modelName).find((rb) => rb.binding.isOfficial)
  if (!official) return null

  const resolved = await getStudioProviderKey(ownerId, official.provider.id)
  if (resolved.kind === "none") return null
  if (resolved.kind === "blocked") return { kind: "blocked" }

  // Project the (possibly disabled) official binding, then force it usable with
  // the studio's single key: active, non-pool, key preset (skips our key pool).
  const base = projectBinding(official)
  return {
    kind: "use",
    template: {
      ...base,
      api_key: resolved.key,
      api_key_id: null,
      api_key_pool: false,
      is_active: true,
    },
    exclusive: resolved.exclusive,
  }
}
