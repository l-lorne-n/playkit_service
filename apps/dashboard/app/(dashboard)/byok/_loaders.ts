import { listStudioProviderKeys, type StudioKeyRow } from "@playkit/db"
import { listAllResolvedBindings, getProviderById } from "@playkit/db/model-catalog"
import { getOwnerContext } from "@/utils/owner"

export interface ByokProviderVM {
  /** Catalog provider id, e.g. "google" | "openai" | "anthropic" | "deepseek". */
  id: string
  displayName: string
  /** Catalog model names this provider is the official binding for (for display). */
  models: string[]
  /** The studio's active key for this provider, if any. */
  active: {
    expiresAt: string | null
    updatedAt: string
    /** true = this provider's models run ONLY on this key (no platform fallback). */
    exclusive: boolean
  } | null
}

export interface ByokView {
  ownerId: string
  isOrganization: boolean
  /** Whether the current user may add/rotate/disable keys (owner or org admin). */
  canManage: boolean
  providers: ByokProviderVM[]
}

/** Distinct first-party providers that carry an official binding, with the models they cover. */
function officialProviders(): { id: string; displayName: string; models: string[] }[] {
  const byProvider = new Map<string, Set<string>>()
  for (const rb of listAllResolvedBindings()) {
    if (!rb.binding.isOfficial) continue
    const set = byProvider.get(rb.provider.id) ?? new Set<string>()
    set.add(rb.model.modelName)
    byProvider.set(rb.provider.id, set)
  }
  return Array.from(byProvider.entries())
    .map(([id, models]) => ({
      id,
      displayName: getProviderById(id)?.displayName ?? id,
      models: Array.from(models).sort(),
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName))
}

export async function loadByokView(): Promise<ByokView> {
  const { ownerId, isOrganization, orgRole } = await getOwnerContext()

  // Personal workspace: the user IS the owner → may manage. Org: only org admins.
  const canManage = !isOrganization || orgRole === "org:admin"

  const keys: StudioKeyRow[] = await listStudioProviderKeys(ownerId)
  const activeByProvider = new Map(keys.filter((k) => k.is_active).map((k) => [k.provider, k]))

  const providers: ByokProviderVM[] = officialProviders().map((p) => {
    const active = activeByProvider.get(p.id)
    return {
      id: p.id,
      displayName: p.displayName,
      models: p.models,
      active: active
        ? { expiresAt: active.expires_at, updatedAt: active.updated_at, exclusive: active.exclusive }
        : null,
    }
  })

  return { ownerId, isOrganization, canManage, providers }
}
