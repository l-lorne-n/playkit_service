import { db } from "@playkit/db"
import { registered_clients } from "@playkit/db/schema"
import { eq } from '@playkit/db/orm'
import bcrypt from 'bcryptjs'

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

/**
 * 根据 client_id 获取已注册客户端
 */
export async function getRegisteredClient(clientId: string): Promise<RegisteredClient | null> {
  const [client] = await db
    .select()
    .from(registered_clients)
    .where(eq(registered_clients.client_id, clientId))
    .limit(1)
  return (client as RegisteredClient) || null
}

/**
 * 验证客户端密钥
 */
export async function verifyClientSecret(clientId: string, secret: string): Promise<boolean> {
  const client = await getRegisteredClient(clientId)
  if (!client || !client.client_secret_hash) return false
  return bcrypt.compare(secret, client.client_secret_hash)
}

/**
 * 检查客户端是否可以对指定 game 和 scope 执行 auto-consent
 * 返回详细结果以便调试
 */
export async function canAutoConsent(
  clientId: string,
  gameId: string | null,
  scope: string
): Promise<{ allowed: boolean; client: RegisteredClient | null; reason?: string }> {
  const client = await getRegisteredClient(clientId)

  if (!client) {
    return { allowed: false, client: null, reason: 'client_not_found' }
  }

  if (!client.is_active) {
    return { allowed: false, client, reason: 'client_inactive' }
  }

  if (!client.auto_consent) {
    return { allowed: false, client, reason: 'auto_consent_disabled' }
  }

  if (!client.client_secret_hash) {
    return { allowed: false, client, reason: 'no_secret_configured' }
  }

  // 检查 scope 是否允许
  if (client.allowed_scopes && client.allowed_scopes.length > 0) {
    if (!client.allowed_scopes.includes(scope)) {
      return { allowed: false, client, reason: 'scope_not_allowed' }
    }
  }

  // 检查 game 是否允许（null/空数组 表示允许所有游戏）
  if (client.allowed_game_ids && client.allowed_game_ids.length > 0 && gameId) {
    if (!client.allowed_game_ids.includes(gameId)) {
      return { allowed: false, client, reason: 'game_not_allowed' }
    }
  }

  return { allowed: true, client }
}

/**
 * 创建客户端密钥哈希（用于注册新客户端）
 */
export async function hashClientSecret(secret: string): Promise<string> {
  return bcrypt.hash(secret, 12)
}
