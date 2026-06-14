/**
 * BYOK serving hook.
 *
 * If a request's studio (game.owner_id) has an active key for a model's OFFICIAL
 * first-party binding provider, build a template for that binding carrying the
 * studio's key. Callers PREPEND it to the failover template list so it is tried
 * first; on any failure the existing failover continues to our normal bindings
 * (decision: BYOK key failure falls back to the platform pool).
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

export async function buildByokTemplate(
  modelName: string,
  ownerId: string | null | undefined,
): Promise<PlatformModelTemplate | null> {
  if (!ownerId) return null

  const official = getBindingsByModel(modelName).find((rb) => rb.binding.isOfficial)
  if (!official) return null

  const studioKey = await getStudioProviderKey(ownerId, official.provider.id)
  if (!studioKey) return null

  // Project the (possibly disabled) official binding, then force it usable with
  // the studio's single key: active, non-pool, key preset (skips our key pool).
  const base = projectBinding(official)
  return {
    ...base,
    api_key: studioKey,
    api_key_id: null,
    api_key_pool: false,
    is_active: true,
  }
}
