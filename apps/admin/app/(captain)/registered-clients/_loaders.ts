import "server-only"
import { listAllRegisteredClients } from "@playkit/db"
import type {
  RegisteredClientListResult,
  RegisteredClientRow,
} from "./_types"

export async function listRegisteredClients(params: {
  search: string
}): Promise<RegisteredClientListResult> {
  const data = await listAllRegisteredClients()
  const rows: RegisteredClientRow[] = data.map((c) => ({
    id: c.id,
    clientId: c.client_id,
    clientName: c.client_name,
    autoConsent: c.auto_consent,
    allowedScopes: c.allowed_scopes ?? [],
    allowedGameIds: c.allowed_game_ids,
    isActive: c.is_active,
    createdAt: c.created_at,
    notes: c.notes,
  }))

  const q = params.search.trim().toLowerCase()
  const filtered = q
    ? rows.filter(
        (r) =>
          r.clientId.toLowerCase().includes(q) ||
          r.clientName.toLowerCase().includes(q) ||
          (r.notes ?? "").toLowerCase().includes(q),
      )
    : rows

  return { rows: filtered, total: filtered.length }
}
