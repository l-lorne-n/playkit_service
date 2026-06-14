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
