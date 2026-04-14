// Registered OAuth clients management operations (admin)
import { db } from "../drizzle"
import { registered_clients } from "../schema/schema"
import { asc, eq } from "drizzle-orm"

export type RegisteredClientRecord = {
  id: string
  client_id: string
  client_name: string
  auto_consent: boolean
  allowed_scopes: string[] | null
  allowed_game_ids: string[] | null
  is_active: boolean
  created_at: string | null
  updated_at: string | null
  notes: string | null
}

export async function listAllRegisteredClients(): Promise<RegisteredClientRecord[]> {
  const rows = await db
    .select({
      id: registered_clients.id,
      client_id: registered_clients.client_id,
      client_name: registered_clients.client_name,
      auto_consent: registered_clients.auto_consent,
      allowed_scopes: registered_clients.allowed_scopes,
      allowed_game_ids: registered_clients.allowed_game_ids,
      is_active: registered_clients.is_active,
      created_at: registered_clients.created_at,
      updated_at: registered_clients.updated_at,
      notes: registered_clients.notes,
    })
    .from(registered_clients)
    .orderBy(asc(registered_clients.created_at))

  return rows.map((r) => ({
    id: r.id,
    client_id: r.client_id,
    client_name: r.client_name,
    auto_consent: r.auto_consent,
    allowed_scopes: r.allowed_scopes ?? null,
    allowed_game_ids: r.allowed_game_ids ?? null,
    is_active: r.is_active,
    created_at: r.created_at ?? null,
    updated_at: r.updated_at ?? null,
    notes: r.notes ?? null,
  }))
}

export async function getRegisteredClientById(
  id: string,
): Promise<RegisteredClientRecord | null> {
  const rows = await db
    .select()
    .from(registered_clients)
    .where(eq(registered_clients.id, id))
    .limit(1)

  if (rows.length === 0) return null
  const r = rows[0]
  return {
    id: r.id,
    client_id: r.client_id,
    client_name: r.client_name,
    auto_consent: r.auto_consent,
    allowed_scopes: r.allowed_scopes ?? null,
    allowed_game_ids: r.allowed_game_ids ?? null,
    is_active: r.is_active,
    created_at: r.created_at ?? null,
    updated_at: r.updated_at ?? null,
    notes: r.notes ?? null,
  }
}

export async function createRegisteredClient(data: {
  clientId: string
  clientName: string
  clientSecretHash: string
  autoConsent: boolean
  allowedScopes: string[]
  allowedGameIds: string[] | null
  notes: string | null
}): Promise<RegisteredClientRecord> {
  const [row] = await db
    .insert(registered_clients)
    .values({
      client_id: data.clientId,
      client_name: data.clientName,
      client_secret_hash: data.clientSecretHash,
      auto_consent: data.autoConsent,
      allowed_scopes: data.allowedScopes,
      allowed_game_ids: data.allowedGameIds,
      notes: data.notes,
    })
    .returning()

  return {
    id: row.id,
    client_id: row.client_id,
    client_name: row.client_name,
    auto_consent: row.auto_consent,
    allowed_scopes: row.allowed_scopes ?? null,
    allowed_game_ids: row.allowed_game_ids ?? null,
    is_active: row.is_active,
    created_at: row.created_at ?? null,
    updated_at: row.updated_at ?? null,
    notes: row.notes ?? null,
  }
}

export async function updateRegisteredClient(
  id: string,
  data: {
    clientName?: string
    autoConsent?: boolean
    allowedScopes?: string[]
    allowedGameIds?: string[] | null
    notes?: string | null
    isActive?: boolean
  },
): Promise<void> {
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  }
  if (data.clientName !== undefined) patch.client_name = data.clientName
  if (data.autoConsent !== undefined) patch.auto_consent = data.autoConsent
  if (data.allowedScopes !== undefined) patch.allowed_scopes = data.allowedScopes
  if (data.allowedGameIds !== undefined)
    patch.allowed_game_ids = data.allowedGameIds
  if (data.notes !== undefined) patch.notes = data.notes
  if (data.isActive !== undefined) patch.is_active = data.isActive

  await db
    .update(registered_clients)
    .set(patch)
    .where(eq(registered_clients.id, id))
}

export async function rotateRegisteredClientSecret(
  id: string,
  newSecretHash: string,
): Promise<void> {
  await db
    .update(registered_clients)
    .set({
      client_secret_hash: newSecretHash,
      updated_at: new Date().toISOString(),
    })
    .where(eq(registered_clients.id, id))
}

export async function deleteRegisteredClient(id: string): Promise<void> {
  await db.delete(registered_clients).where(eq(registered_clients.id, id))
}
