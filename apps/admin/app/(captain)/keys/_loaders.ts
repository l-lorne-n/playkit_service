import "server-only"
import { getAllProviderKeys, getTemplatesUsingKey } from "@playkit/db"
import { PREDEFINED_PROVIDERS } from "@/lib/provider-definitions"
import type {
  KeyListResult,
  KeyRow,
  ProviderOption,
  TemplateUsingKey,
} from "./_types"

function toRow(
  k: Awaited<ReturnType<typeof getAllProviderKeys>>[number],
): KeyRow {
  return {
    id: k.id,
    provider: k.provider,
    keyName: k.key_name,
    description: k.description ?? "",
    isActive: Boolean(k.is_active),
    usageCount: Number(k.usage_count ?? 0),
    consecutiveErrors: Number(k.consecutive_errors ?? 0),
    lastUsedAt: k.last_used_at ?? null,
    lastSuccessAt: k.last_success_at ?? null,
    lastErrorAt: k.last_error_at ?? null,
    expiresAt: k.expires_at ?? null,
    createdAt: k.created_at ?? null,
    updatedAt: k.updated_at ?? null,
  }
}

export async function listKeys(params: {
  search: string
  provider: string
  page: number
  pageSize: number
}): Promise<KeyListResult> {
  const keys = await getAllProviderKeys()
  const query = params.search.trim().toLowerCase()

  const filtered = keys
    .map(toRow)
    .filter((r) => {
      if (params.provider && r.provider !== params.provider) return false
      if (!query) return true
      return (
        r.keyName.toLowerCase().includes(query) ||
        r.provider.toLowerCase().includes(query) ||
        r.description.toLowerCase().includes(query)
      )
    })

  const total = filtered.length
  const offset = (params.page - 1) * params.pageSize
  const rows = filtered.slice(offset, offset + params.pageSize)

  return { rows, total }
}

export function listProviderOptions(): ProviderOption[] {
  return Object.entries(PREDEFINED_PROVIDERS).map(([value, p]) => ({
    value,
    label: p.name,
  }))
}

export async function getTemplatesForKey(
  keyId: string,
): Promise<TemplateUsingKey[]> {
  const templates = await getTemplatesUsingKey(keyId)
  return templates.map((t) => ({
    id: t.id,
    modelName: t.model_name,
    correspondingModelName: t.corresponding_model_name,
    provider: t.provider,
    isActive: Boolean(t.is_active),
  }))
}
