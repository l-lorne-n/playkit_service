// Key Vault 统一密钥管理系统
import * as Sentry from "@sentry/nextjs"
import { db } from "../drizzle"
import { provider_keys } from "../schema/schema"
import { encryptApiKey, decryptApiKey } from "../encryption"
import { createAdminAction } from "./admin"
import { ERROR_CODES, ErrorCode } from "@playkit/common/errors"
import { eq, and, asc, desc, sql, isNull, isNotNull, ne, lte, gt } from "drizzle-orm"
import type { ProviderKey, KeyVaultStats } from "../types"
import { listAllResolvedBindings, projectBinding } from "../model-catalog"

/**
 * Stage 5: look up catalog bindings whose `key_reference` matches a given
 * `provider:key_name` (or `provider:*` pool). Replaces the legacy SQL JOIN
 * against `platform_model_templates.key_reference` which no longer exists.
 *
 * Returns a list of `(id, model_name, corresponding_model_name, provider,
 * is_active, base_url, model_type)` tuples matching the columns the legacy
 * SELECT returned. is_active is hard-coded to `true` because the catalog
 * surfaces only active bindings — model_display can flip is_active at
 * runtime via overlay, but we don't model that here.
 */
function lookupBindingsByKeyReference(keyReference: string): Array<{
  id: string
  model_name: string
  corresponding_model_name: string
  provider: string
  is_active: boolean
  base_url: string
  model_type: string
}> {
  return listAllResolvedBindings()
    .filter((rb) => rb.provider.keyRef === keyReference)
    .map((rb) => {
      const projected = projectBinding(rb)
      return {
        id: projected.id,
        model_name: projected.model_name,
        corresponding_model_name: projected.corresponding_model_name,
        provider: projected.provider,
        is_active: projected.is_active,
        base_url: projected.base_url,
        model_type: projected.model_type ?? "text",
      }
    })
}

/**
 * 获取所有provider密钥
 */
export async function getAllProviderKeys(): Promise<ProviderKey[]> {
  return await db
    .select()
    .from(provider_keys)
    .orderBy(asc(provider_keys.provider), asc(provider_keys.key_name))
}

/**
 * 获取指定provider的所有密钥
 */
export async function getProviderKeys(provider: string): Promise<ProviderKey[]> {
  return await db
    .select()
    .from(provider_keys)
    .where(eq(provider_keys.provider, provider))
    .orderBy(asc(provider_keys.key_name))
}

/**
 * 获取指定provider的激活密钥
 */
export async function getActiveProviderKeys(provider: string): Promise<ProviderKey[]> {
  return await db
    .select()
    .from(provider_keys)
    .where(and(
      eq(provider_keys.provider, provider),
      eq(provider_keys.is_active, true)
    ))
    .orderBy(asc(provider_keys.consecutive_errors), asc(provider_keys.usage_count))
}

/**
 * 创建新的provider密钥
 */
export async function createProviderKey(data: {
  provider: string
  keyName: string
  description: string
  apiKey: string
  expiresAt?: string | null
  adminUserId: string
}): Promise<ProviderKey> {
  try {
    // 检查密钥名称是否已存在
    const existing = await db
      .select({ id: provider_keys.id })
      .from(provider_keys)
      .where(and(
        eq(provider_keys.provider, data.provider),
        eq(provider_keys.key_name, data.keyName)
      ))

    if (existing.length > 0) {
      throw new Error(`密钥名称 "${data.keyName}" 在 ${data.provider} provider 中已存在`)
    }

    // 加密API密钥
    const encryptedApiKey = await encryptApiKey(data.apiKey)

    const result = await db
      .insert(provider_keys)
      .values({
        provider: data.provider,
        key_name: data.keyName,
        description: data.description,
        encrypted_api_key: encryptedApiKey,
        expires_at: data.expiresAt || null,
        last_success_at: new Date().toISOString()
      })
      .returning()

    const providerKey = result[0] as ProviderKey

    // 记录管理员操作
    await createAdminAction(data.adminUserId, "create_provider_key", "provider_key", providerKey.id, {
      provider: data.provider,
      key_name: data.keyName,
      description: data.description
    })

    // Invalidate routing table (new key available for templates)
    try {
      const { invalidateRoutingTable } = await import("../routing-table")
      await invalidateRoutingTable()
    } catch {}

    return providerKey
  } catch (error) {
    console.error("Failed to create provider key:", error)
    Sentry.captureException(error, {
      tags: { feature: "key-vault", action: "create-provider-key" },
      extra: { provider: data.provider, keyName: data.keyName }
    })
    const message = error instanceof Error ? error.message : "Unknown error"
    throw new Error(`Failed to create provider key: ${message}`)
  }
}

/**
 * 更新provider密钥
 */
export async function updateProviderKey(
  keyId: string,
  data: {
    keyName?: string
    description?: string
    apiKey?: string
    isActive?: boolean
    expiresAt?: string | null
    adminUserId: string
  }
): Promise<ProviderKey> {
  try {
    // 获取现有密钥信息
    const existing = await db
      .select()
      .from(provider_keys)
      .where(eq(provider_keys.id, keyId))

    if (existing.length === 0) {
      throw new Error("Provider key not found")
    }

    const currentKey = existing[0] as ProviderKey

    // 准备更新数据
    const updateData: any = {
      updated_at: new Date().toISOString()
    }

    if (data.keyName !== undefined) {
      // 检查新名称是否与其他密钥冲突
      const nameCheck = await db
        .select({ id: provider_keys.id })
        .from(provider_keys)
        .where(and(
          eq(provider_keys.provider, currentKey.provider),
          eq(provider_keys.key_name, data.keyName),
          ne(provider_keys.id, keyId)
        ))

      if (nameCheck.length > 0) {
        throw new Error(`密钥名称 "${data.keyName}" 在 ${currentKey.provider} provider 中已存在`)
      }

      updateData.key_name = data.keyName
    }

    if (data.description !== undefined) {
      updateData.description = data.description
    }

    if (data.apiKey !== undefined) {
      // 重新加密新的API密钥
      updateData.encrypted_api_key = await encryptApiKey(data.apiKey)
      updateData.consecutive_errors = 0 // 重置错误计数
      updateData.last_success_at = new Date().toISOString()
    }

    if (data.isActive !== undefined) {
      updateData.is_active = data.isActive
    }

    if (data.expiresAt !== undefined) {
      updateData.expires_at = data.expiresAt
    }

    // 执行更新
    const result = await db
      .update(provider_keys)
      .set(updateData)
      .where(eq(provider_keys.id, keyId))
      .returning()

    if (!result || result.length === 0) {
      throw new Error("No key was updated - key may not exist")
    }

    const updatedKey = result[0] as ProviderKey

    // 记录管理员操作
    await createAdminAction(data.adminUserId, "update_provider_key", "provider_key", keyId, {
      provider: currentKey.provider,
      key_name: currentKey.key_name,
      changes: {
        key_name: data.keyName,
        description: data.description,
        api_key_changed: data.apiKey !== undefined,
        is_active: data.isActive,
        expires_at: data.expiresAt
      }
    })

    // Invalidate routing table (key changed)
    try {
      const { invalidateRoutingTable } = await import("../routing-table")
      await invalidateRoutingTable()
    } catch {}

    return updatedKey
  } catch (error) {
    console.error("Failed to update provider key:", error)
    Sentry.captureException(error, {
      tags: { feature: "key-vault", action: "update-provider-key" },
      extra: { keyId }
    })
    const message = error instanceof Error ? error.message : "Unknown error"
    throw new Error(`Failed to update provider key: ${message}`)
  }
}

export interface DeleteProviderKeyResult {
  success: boolean
  errorCode?: ErrorCode
  templatesUsingKey?: Array<{
    id: string
    model_name: string
    corresponding_model_name: string
    provider: string
    is_active: boolean
  }>
}

/**
 * 删除provider密钥
 */
export async function deleteProviderKey(keyId: string, adminUserId: string): Promise<DeleteProviderKeyResult> {
  try {
    // 获取密钥信息用于日志
    const keyInfo = await db
      .select({
        provider: provider_keys.provider,
        key_name: provider_keys.key_name
      })
      .from(provider_keys)
      .where(eq(provider_keys.id, keyId))

    if (keyInfo.length === 0) {
      return { success: false, errorCode: ERROR_CODES.KEY_NOT_FOUND }
    }

    const keyData = keyInfo[0]
    const keyReference = `${keyData.provider}:${keyData.key_name}`

    // Stage 5: bindings live in the catalog, not the DB. Check whether any
    // catalog binding references this key (either via `provider:key_name`
    // or via the `provider:*` pool ref).
    const poolReference = `${keyData.provider}:*`
    const templatesUsingKey = [
      ...lookupBindingsByKeyReference(keyReference),
      ...lookupBindingsByKeyReference(poolReference),
    ]

    if (templatesUsingKey.length > 0) {
      return {
        success: false,
        errorCode: ERROR_CODES.KEY_IN_USE,
        templatesUsingKey: templatesUsingKey.map((t) => ({
          id: t.id,
          model_name: t.model_name,
          corresponding_model_name: t.corresponding_model_name,
          provider: t.provider,
          is_active: t.is_active,
        })),
      }
    }

    // 删除密钥（会级联删除相关的usage logs）
    await db
      .delete(provider_keys)
      .where(eq(provider_keys.id, keyId))

    // 记录管理员操作
    await createAdminAction(adminUserId, "delete_provider_key", "provider_key", keyId, {
      provider: keyData.provider,
      key_name: keyData.key_name
    })

    // Invalidate routing table (key removed)
    try {
      const { invalidateRoutingTable } = await import("../routing-table")
      await invalidateRoutingTable()
    } catch {}

    return { success: true }

  } catch (error) {
    console.error("Failed to delete provider key:", error)
    Sentry.captureException(error, {
      tags: { feature: "key-vault", action: "delete-provider-key" },
      extra: { keyId }
    })
    return { success: false, errorCode: ERROR_CODES.KEY_DELETE_FAILED }
  }
}

/**
 * 根据密钥引用解析并解密API密钥
 * 支持两种 grammar：
 *   - "provider:key_name"  精确引用一个 key
 *   - "provider:*"         池模式：返回当前 consecutive_errors 最小的 active key
 *
 * 注意：此函数只负责"解密并返回"，不再 fire-and-forget 更新 usage/error 统计——
 * 调用方应在拿到真正执行结果后，调用 recordKeySuccess / recordKeyFailure。
 */
export async function resolveKeyReference(
  keyReference: string,
  operation: string = "decrypt"
): Promise<{ apiKey: string; keyId: string; pool: boolean }> {
  try {
    const [provider, keyName] = keyReference.split(':')

    if (!provider || !keyName) {
      throw new Error(`Invalid key reference format: ${keyReference}. Expected format: provider:key_name or provider:*`)
    }

    if (keyName === "*") {
      const activeKeys = await getActiveProviderKeys(provider)
      if (activeKeys.length === 0) {
        throw new Error(`No active keys in pool: ${keyReference}`)
      }
      const picked = activeKeys[0]
      const apiKey = await decryptApiKey(picked.encrypted_api_key)
      return { apiKey, keyId: picked.id, pool: true }
    }

    const keyResult = await db
      .select()
      .from(provider_keys)
      .where(and(
        eq(provider_keys.provider, provider),
        eq(provider_keys.key_name, keyName)
      ))

    if (keyResult.length === 0) {
      throw new Error(`密钥引用未找到: ${keyReference}`)
    }

    const providerKey = keyResult[0] as ProviderKey

    if (!providerKey.is_active) {
      throw new Error(`密钥已禁用: ${keyReference}`)
    }

    const apiKey = await decryptApiKey(providerKey.encrypted_api_key)

    return { apiKey, keyId: providerKey.id, pool: false }

  } catch (error) {
    console.error("Failed to resolve key reference:", error)
    Sentry.captureException(error, {
      tags: { feature: "key-vault", action: "resolve-key-reference" },
      extra: { keyReference, operation }
    })
    throw error
  }
}

/**
 * 校验 key_reference 是否合法（admin 写路径使用，不改统计）。
 * 支持 provider:key_name 精确引用 和 provider:* 池引用。
 */
export async function validateKeyReference(keyReference: string): Promise<void> {
  const [provider, keyName] = keyReference.split(':')
  if (!provider || !keyName) {
    throw new Error(`Invalid key reference format: ${keyReference}. Expected format: provider:key_name or provider:*`)
  }

  if (keyName === "*") {
    const activeKeys = await getActiveProviderKeys(provider)
    if (activeKeys.length === 0) {
      throw new Error(`No active keys in pool for provider: ${provider}`)
    }
    return
  }

  const keyResult = await db
    .select({ id: provider_keys.id, is_active: provider_keys.is_active })
    .from(provider_keys)
    .where(and(
      eq(provider_keys.provider, provider),
      eq(provider_keys.key_name, keyName)
    ))

  if (keyResult.length === 0) {
    throw new Error(`密钥引用未找到: ${keyReference}`)
  }
  if (!keyResult[0].is_active) {
    throw new Error(`密钥已禁用: ${keyReference}`)
  }
}

/**
 * 只对 key 归因错误（认证 / 限流）increment consecutive_errors。
 * 其它错误（provider 5xx、用户 400、moderation 等）不动计数，只更新 last_error_at。
 * 这个集合是故意窄的 —— 后续要收窄/放宽都改这里。
 */
const KEY_ATTRIBUTABLE_ERROR_CODES = new Set<string>([
  ERROR_CODES.PROVIDER_AUTH_ERROR,
  ERROR_CODES.PROVIDER_RATE_LIMIT,
])

export async function recordKeySuccess(keyId: string): Promise<void> {
  try {
    const now = new Date().toISOString()
    await db.update(provider_keys)
      .set({
        consecutive_errors: 0,
        usage_count: sql`COALESCE(${provider_keys.usage_count}, 0) + 1`,
        last_used_at: now,
        last_success_at: now,
      })
      .where(eq(provider_keys.id, keyId))
  } catch (err) {
    console.error("[KEY-VAULT] recordKeySuccess failed:", err)
  }
}

export async function recordKeyFailure(
  keyId: string,
  errorCode: string
): Promise<{ incremented: boolean }> {
  const incremented = KEY_ATTRIBUTABLE_ERROR_CODES.has(errorCode)
  try {
    const now = new Date().toISOString()
    if (incremented) {
      await db.update(provider_keys)
        .set({
          consecutive_errors: sql`COALESCE(${provider_keys.consecutive_errors}, 0) + 1`,
          last_error_at: now,
          last_used_at: now,
        })
        .where(eq(provider_keys.id, keyId))
    } else {
      await db.update(provider_keys)
        .set({
          last_error_at: now,
          last_used_at: now,
        })
        .where(eq(provider_keys.id, keyId))
    }
  } catch (err) {
    console.error("[KEY-VAULT] recordKeyFailure failed:", err)
  }
  return { incremented }
}

/**
 * 池模式：从 provider 的 active key 里挑一个尚未尝试过的（按 consecutive_errors 升序）。
 * 耗尽时返回 null，调用方应据此冒泡到外层 template failover。
 */
export async function selectNextPoolKey(
  provider: string,
  excludedKeyIds: string[]
): Promise<{ keyId: string; apiKey: string } | null> {
  const activeKeys = await getActiveProviderKeys(provider)
  const picked = activeKeys.find(k => !excludedKeyIds.includes(k.id))
  if (!picked) return null
  const apiKey = await decryptApiKey(picked.encrypted_api_key)
  return { keyId: picked.id, apiKey }
}

/**
 * 测试密钥的有效性
 * 通过内部API端点调用核心AI逻辑
 */
export async function testProviderKey(keyId: string): Promise<{
  success: boolean
  error?: string
  responseTime: number
  testedModel?: string
}> {
  const startTime = Date.now()
  console.log(`[KEY-VAULT] Starting test for keyId: ${keyId}`)

  try {
    const keyResult = await db
      .select()
      .from(provider_keys)
      .where(eq(provider_keys.id, keyId))

    if (keyResult.length === 0) {
      console.log(`[KEY-VAULT] Key not found: ${keyId}`)
      return {
        success: false,
        error: "密钥不存在",
        responseTime: Date.now() - startTime
      }
    }

    const providerKey = keyResult[0] as ProviderKey
    console.log(`[KEY-VAULT] Found key: ${providerKey.provider}:${providerKey.key_name}, active: ${providerKey.is_active}`)

    // 构建密钥引用
    const keyReference = `${providerKey.provider}:${providerKey.key_name}`
    console.log(`[KEY-VAULT] Key reference: ${keyReference}`)

    // Stage 5: lookup goes through the catalog. Also include the pool ref
    // because key tests should cover models that consume the provider pool.
    const poolReference = `${providerKey.provider}:*`
    const modelsUsingKey = [
      ...lookupBindingsByKeyReference(keyReference),
      ...lookupBindingsByKeyReference(poolReference),
    ].filter((m) => m.is_active)

    console.log(`[KEY-VAULT] Found ${modelsUsingKey.length} active models using this key:`)
    modelsUsingKey.forEach((model, index) => {
      console.log(`[KEY-VAULT]   [${index}] ${model.model_name} (${model.model_type}) -> ${model.corresponding_model_name} @ ${model.base_url}`)
    })

    if (modelsUsingKey.length === 0) {
      console.log(`[KEY-VAULT] No active models found for key: ${keyReference}`)
      return {
        success: false,
        error: "没有找到使用此密钥的活跃模型",
        responseTime: Date.now() - startTime
      }
    }

    // 随机选择一个模型进行测试
    const randomModelIndex = Math.floor(Math.random() * modelsUsingKey.length)
    const randomModel = modelsUsingKey[randomModelIndex]
    console.log(`[KEY-VAULT] Selected model for testing: [${randomModelIndex}] ${randomModel.model_name} (${randomModel.model_type})`)

    // 解密密钥进行测试
    const decryptedKey = await decryptApiKey(providerKey.encrypted_api_key)
    console.log(`[KEY-VAULT] Decrypted API key successfully, length: ${decryptedKey.length}`)

    // 通过内部API端点进行测试
    let testSuccess = false
    let testError: string | null = null

    try {
      console.log(`[KEY-VAULT] Calling internal test API for ${randomModel.model_type} model: ${randomModel.model_name}`)

      // Build absolute URL for server-side fetch (required on Vercel)
      const baseUrl = process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

      // 调用内部测试端点
      const internalTestResponse = await fetch(`${baseUrl}/api/internal/test-model`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template: randomModel,
          apiKey: decryptedKey
        })
      })

      if (internalTestResponse.ok) {
        const testResult = await internalTestResponse.json()

        if (testResult.success) {
          console.log(`[KEY-VAULT] Internal test successful:`, {
            text: testResult.result?.text?.substring(0, 50) + '...',
            usage: testResult.result?.usage,
            finishReason: testResult.result?.finishReason
          })
          testSuccess = true
        } else {
          testError = testResult.error || "Internal test reported failure"
          console.log(`[KEY-VAULT] Internal test failed:`, testError)
        }
      } else {
        const errorData = await internalTestResponse.json().catch(() => ({}))
        testError = errorData.error || `Internal API error: ${internalTestResponse.status}`
        console.log(`[KEY-VAULT] Internal API call failed:`, testError)
      }

    } catch (error) {
      testError = error instanceof Error ? error.message : "Internal API call failed"
      console.log(`[KEY-VAULT] Exception during internal API call:`, error)
      Sentry.captureException(error, {
        tags: { feature: "key-vault", action: "test-provider-key-internal" },
        extra: { keyId, modelName: randomModel.model_name }
      })
    }

    const responseTime = Date.now() - startTime
    console.log(`[KEY-VAULT] Test completed in ${responseTime}ms, success: ${testSuccess}`)

    if (testSuccess) {
      console.log(`[KEY-VAULT] Test passed! Updating success statistics.`)
      // 更新成功统计
      await db
        .update(provider_keys)
        .set({
          consecutive_errors: 0,
          last_success_at: new Date().toISOString()
        })
        .where(eq(provider_keys.id, keyId))

      return {
        success: true,
        responseTime,
        testedModel: randomModel.model_name
      }
    } else {
      console.log(`[KEY-VAULT] Test failed with error: ${testError}. Updating error statistics.`)
      // 更新错误统计
      await db
        .update(provider_keys)
        .set({
          consecutive_errors: sql`${provider_keys.consecutive_errors} + 1`,
          last_error_at: new Date().toISOString()
        })
        .where(eq(provider_keys.id, keyId))

      return {
        success: false,
        error: testError || "API测试失败",
        responseTime,
        testedModel: randomModel.model_name
      }
    }

  } catch (error) {
    const responseTime = Date.now() - startTime
    const errorMessage = error instanceof Error ? error.message : "Unknown error"

    Sentry.captureException(error, {
      tags: { feature: "key-vault", action: "test-provider-key" },
      extra: { keyId, responseTime }
    })

    // 更新错误统计
    if (keyId) {
      await db
        .update(provider_keys)
        .set({
          consecutive_errors: sql`${provider_keys.consecutive_errors} + 1`,
          last_error_at: new Date().toISOString()
        })
        .where(eq(provider_keys.id, keyId))
    }

    return {
      success: false,
      error: errorMessage,
      responseTime
    }
  }
}

/**
 * 获取Key Vault统计信息
 */
export async function getKeyVaultStats(): Promise<KeyVaultStats> {
  try {
    // 总体统计
    const totalStats = await db
      .select({
        total_keys: sql<number>`COUNT(*)::int`,
        active_keys: sql<number>`COUNT(*) FILTER (WHERE ${provider_keys.is_active} = true)::int`,
        inactive_keys: sql<number>`COUNT(*) FILTER (WHERE ${provider_keys.is_active} = false)::int`,
        keys_with_errors: sql<number>`COUNT(*) FILTER (WHERE ${provider_keys.consecutive_errors} > 0)::int`
      })
      .from(provider_keys)

    // 按provider分组统计
    const providerStats = await db
      .select({
        provider: provider_keys.provider,
        key_count: sql<number>`COUNT(*)::int`,
        active_count: sql<number>`COUNT(*) FILTER (WHERE ${provider_keys.is_active} = true)::int`,
        error_count: sql<number>`COUNT(*) FILTER (WHERE ${provider_keys.consecutive_errors} > 0)::int`
      })
      .from(provider_keys)
      .groupBy(provider_keys.provider)
      .orderBy(asc(provider_keys.provider))

    const stats = totalStats[0]

    return {
      totalKeys: Number(stats.total_keys) || 0,
      activeKeys: Number(stats.active_keys) || 0,
      inactiveKeys: Number(stats.inactive_keys) || 0,
      keysWithErrors: Number(stats.keys_with_errors) || 0,
      providers: providerStats.map(p => ({
        provider: p.provider,
        key_count: Number(p.key_count) || 0,
        active_count: Number(p.active_count) || 0,
        error_count: Number(p.error_count) || 0
      }))
    }
  } catch (error) {
    console.error("Failed to get key vault stats:", error)
    Sentry.captureException(error, {
      tags: { feature: "key-vault", action: "get-stats" }
    })
    return {
      totalKeys: 0,
      activeKeys: 0,
      inactiveKeys: 0,
      keysWithErrors: 0,
      providers: []
    }
  }
}

/**
 * 获取即将过期的密钥（15天内）
 */
export async function getExpiringKeys(): Promise<ProviderKey[]> {
  try {
    return await db
      .select()
      .from(provider_keys)
      .where(and(
        isNotNull(provider_keys.expires_at),
        lte(provider_keys.expires_at, sql`NOW() + INTERVAL '15 days'`),
        gt(provider_keys.expires_at, sql`NOW()`)
      ))
      .orderBy(asc(provider_keys.expires_at))
  } catch (error) {
    console.error("Failed to get expiring keys:", error)
    Sentry.captureException(error, {
      tags: { feature: "key-vault", action: "get-expiring-keys" }
    })
    return []
  }
}

/**
 * 检查密钥是否即将过期（15天内）
 */
export function isKeyExpiringSoon(key: ProviderKey): boolean {
  if (!key.expires_at) return false

  const expiryDate = new Date(key.expires_at)
  const now = new Date()
  const fifteenDaysFromNow = new Date(now.getTime() + (15 * 24 * 60 * 60 * 1000))

  return expiryDate <= fifteenDaysFromNow && expiryDate > now
}

/**
 * 检查密钥是否已过期
 */
export function isKeyExpired(key: ProviderKey): boolean {
  if (!key.expires_at) return false

  const expiryDate = new Date(key.expires_at)
  const now = new Date()

  return expiryDate <= now
}

/**
 * 获取密钥过期状态信息
 */
export function getKeyExpiryStatus(key: ProviderKey): {
  status: 'valid' | 'warning' | 'expired'
  daysRemaining?: number
  message?: string
} {
  if (!key.expires_at) {
    return { status: 'valid' }
  }

  const expiryDate = new Date(key.expires_at)
  const now = new Date()
  const diffTime = expiryDate.getTime() - now.getTime()
  const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

  if (daysRemaining <= 0) {
    return {
      status: 'expired',
      daysRemaining: 0,
      message: '密钥已过期'
    }
  } else if (daysRemaining <= 15) {
    return {
      status: 'warning',
      daysRemaining,
      message: `密钥将在 ${daysRemaining} 天后过期`
    }
  } else {
    return {
      status: 'valid',
      daysRemaining,
      message: `密钥将在 ${daysRemaining} 天后过期`
    }
  }
}

/**
 * 获取使用指定密钥的所有模板
 */
export async function getTemplatesUsingKey(keyId: string): Promise<Array<{
  id: string
  model_name: string
  corresponding_model_name: string
  provider: string
  is_active: boolean
}>> {
  try {
    // 先获取密钥信息
    const keyInfo = await db
      .select({
        provider: provider_keys.provider,
        key_name: provider_keys.key_name
      })
      .from(provider_keys)
      .where(eq(provider_keys.id, keyId))

    if (keyInfo.length === 0) {
      return []
    }

    const keyData = keyInfo[0]
    const keyReference = `${keyData.provider}:${keyData.key_name}`
    const poolReference = `${keyData.provider}:*`

    // Stage 5: bindings live in the catalog. Surface both the exact
    // reference and the provider pool ref so admin sees the full picture.
    const matches = [
      ...lookupBindingsByKeyReference(keyReference),
      ...lookupBindingsByKeyReference(poolReference),
    ]
      .map(({ id, model_name, corresponding_model_name, provider, is_active }) => ({
        id,
        model_name,
        corresponding_model_name,
        provider,
        is_active,
      }))
      .sort((a, b) => a.model_name.localeCompare(b.model_name))

    return matches
  } catch (error) {
    console.error("Failed to get templates using key:", error)
    Sentry.captureException(error, {
      tags: { feature: "key-vault", action: "get-templates-using-key" },
      extra: { keyId }
    })
    return []
  }
}

/**
 * 批量迁移模板到新密钥
 *
 * Stage 5: `platform_model_templates.key_reference` was dropped — binding
 * `key_reference` now lives in the code-defined catalog
 * (`packages/db/src/model-catalog/models/*.ts`). To re-key a binding,
 * update its `keyReference` in the catalog source and ship a PR; runtime
 * routing-table picks up the change on next refresh.
 *
 * This function is retained as a no-op stub so the admin route exposing it
 * keeps compiling; it returns success with migratedCount=0 and logs a
 * deprecation warning.
 */
export async function migrateTemplatesToNewKey(
  fromKeyId: string,
  toKeyId: string,
  adminUserId: string
): Promise<{ success: boolean; migratedCount: number; error?: string }> {
  try {
    console.warn(
      "[DEPRECATED] migrateTemplatesToNewKey is retired post-Stage-5; binding key_reference lives in the catalog. Edit packages/db/src/model-catalog/models/*.ts and ship a PR.",
    )
    // Record the attempt for audit; no rows are actually mutated.
    await createAdminAction(adminUserId, "migrate_key_templates", "provider_key", fromKeyId, {
      from_key_id: fromKeyId,
      to_key_id: toKeyId,
      migrated_count: 0,
      note: "stage-5-retired",
    })
    return { success: true, migratedCount: 0 }
  } catch (error) {
    console.error("Failed to migrate templates:", error)
    Sentry.captureException(error, {
      tags: { feature: "key-vault", action: "migrate-templates" },
      extra: { fromKeyId, toKeyId }
    })
    return { success: false, migratedCount: 0, error: "迁移失败" }
  }
}
