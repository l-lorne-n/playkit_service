import { db } from "@playkit/db"
import { registered_clients } from "@playkit/db/schema"
import { eq } from '@playkit/db/orm'
import bcrypt from 'bcryptjs'
import { parseScopeRequest, scopesAreClientDistributable } from '@playkit/auth/scopes'

export interface RegisteredClient {
  id: string
  client_id: string
  client_name: string
  client_secret_hash: string | null
  auto_consent: boolean
  allowed_scopes: string[] | null
  allowed_game_ids: string[] | null
  is_active: boolean
  created_at: string | null
  updated_at: string | null
  notes: string | null
}

export async function getRegisteredClient(clientId: string): Promise<RegisteredClient | null> {
  const [client] = await db
    .select()
    .from(registered_clients)
    .where(eq(registered_clients.client_id, clientId))
    .limit(1)
  return (client as RegisteredClient) || null
}

export async function verifyClientSecret(clientId: string, secret: string): Promise<boolean> {
  const client = await getRegisteredClient(clientId)
  if (!client || !client.client_secret_hash) return false
  return bcrypt.compare(secret, client.client_secret_hash)
}

export async function canAutoConsent(
  clientId: string,
  gameId: string | null,
  scope: string
): Promise<{ allowed: boolean; client: RegisteredClient | null; reason?: string }> {
  const client = await getRegisteredClient(clientId)

  if (!client) return { allowed: false, client: null, reason: 'client_not_found' }
  if (!client.is_active) return { allowed: false, client, reason: 'client_inactive' }
  if (!client.auto_consent) return { allowed: false, client, reason: 'auto_consent_disabled' }
  if (!client.client_secret_hash) return { allowed: false, client, reason: 'no_secret_configured' }

  // The scope arg may be a space-delimited set; fail closed on malformed input.
  const requested = parseScopeRequest(scope) ?? []
  const allowedScopes = client.allowed_scopes ?? []

  if (allowedScopes.length > 0) {
    // Every requested entry must be explicitly allowed.
    if (!requested.every((s) => allowedScopes.includes(s))) {
      return { allowed: false, client, reason: 'scope_not_allowed' }
    }
  }

  // Privileged hardening: any non-client-distributable scope (e.g. developer:full
  // or owner scopes) must be explicitly allowlisted. An empty allowed_scopes
  // therefore grants distributable scopes only — closing the empty-allowlist
  // auto-mint hole.
  for (const s of requested) {
    if (!scopesAreClientDistributable([s])) {
      if (allowedScopes.length === 0 || !allowedScopes.includes(s)) {
        return { allowed: false, client, reason: 'privileged_scope_requires_explicit_allowlist' }
      }
    }
  }

  if (client.allowed_game_ids && client.allowed_game_ids.length > 0 && gameId) {
    if (!client.allowed_game_ids.includes(gameId)) {
      return { allowed: false, client, reason: 'game_not_allowed' }
    }
  }

  return { allowed: true, client }
}

export async function hashClientSecret(secret: string): Promise<string> {
  return bcrypt.hash(secret, 12)
}
