// 模型重路由相关功能
import { eq, and, or, desc, sql, count } from "drizzle-orm"
import { db } from "../drizzle"
import { model_reroutes } from "../schema/schema"
import { ALL_MODELS, listAllResolvedBindings, projectBinding } from "../model-catalog"
import { ModelReroute } from "../types"
import { getRedis } from "../redis"

const REROUTE_CACHE_PREFIX = "model:reroute"
const REROUTE_CACHE_TTL = 300 // 5 minutes, consistent with model group cache

/**
 * Invalidate reroute cache for a source model name
 */
async function invalidateRerouteCache(sourceModelName: string): Promise<void> {
  try {
    const redis = getRedis()
    await redis.del(`${REROUTE_CACHE_PREFIX}:${sourceModelName}`)
  } catch (error) {
    console.error("[MODEL-REROUTE] Cache invalidation error:", error)
  }

  // Also invalidate the in-memory routing table (L1 + L2)
  try {
    const { invalidateRoutingTable } = await import("../routing-table")
    await invalidateRoutingTable()
  } catch (error) {
    console.error("[MODEL-REROUTE] Routing table invalidation error:", error)
  }
}

// 创建重路由规则
export async function createReroute(
  sourceModelName: string,
  targetModelName: string,
  reason: string | null,
  createdBy: string,
  isActive: boolean = true,
  rerouteType: 'alias' | 'default_models' | 'temporary' = 'alias'
): Promise<ModelReroute> {
  const result = await db
    .insert(model_reroutes)
    .values({
      source_model_name: sourceModelName,
      target_model_name: targetModelName,
      reason,
      created_by: createdBy,
      is_active: isActive,
      reroute_type: rerouteType,
      updated_at: sql`NOW()`,
    })
    .returning()

  await invalidateRerouteCache(sourceModelName)

  return result[0] as ModelReroute
}

// 获取所有重路由规则
export async function getReroutes(filters?: {
  isActive?: boolean
  sourceModelName?: string
  limit?: number
  offset?: number
}): Promise<ModelReroute[]> {
  const { isActive, sourceModelName, limit = 100, offset = 0 } = filters || {}

  const conditions = []

  if (isActive !== undefined) {
    conditions.push(eq(model_reroutes.is_active, isActive))
  }

  if (sourceModelName) {
    conditions.push(eq(model_reroutes.source_model_name, sourceModelName))
  }

  const result = await db
    .select()
    .from(model_reroutes)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(model_reroutes.created_at))
    .limit(limit)
    .offset(offset)

  return result as ModelReroute[]
}

// 获取单个重路由规则
export async function getRerouteById(id: string): Promise<ModelReroute | null> {
  const result = await db
    .select()
    .from(model_reroutes)
    .where(eq(model_reroutes.id, id))
    .limit(1)

  return result[0] as ModelReroute || null
}

// 获取活跃的重路由规则（用于查询特定模型的重路由）
export async function getActiveRerouteForModel(sourceModelName: string): Promise<ModelReroute | null> {
  const result = await db
    .select()
    .from(model_reroutes)
    .where(
      and(
        eq(model_reroutes.source_model_name, sourceModelName),
        eq(model_reroutes.is_active, true)
      )
    )
    .orderBy(desc(model_reroutes.created_at))
    .limit(1)

  return result[0] as ModelReroute || null
}

// 更新重路由规则
export async function updateReroute(
  id: string,
  updates: {
    sourceModelName?: string
    targetModelName?: string
    reason?: string | null
    isActive?: boolean
  }
): Promise<ModelReroute | null> {
  const { sourceModelName, targetModelName, reason, isActive } = updates

  // 构建更新对象
  const updateData: Record<string, any> = {
    updated_at: sql`NOW()`,
  }

  if (sourceModelName !== undefined) {
    updateData.source_model_name = sourceModelName
  }
  if (targetModelName !== undefined) {
    updateData.target_model_name = targetModelName
  }
  if (reason !== undefined) {
    updateData.reason = reason
  }
  if (isActive !== undefined) {
    updateData.is_active = isActive
  }

  // 如果没有实际更新字段，返回当前记录
  if (Object.keys(updateData).length === 1) { // 只有 updated_at
    return await getRerouteById(id)
  }

  // Get current record for cache invalidation
  const current = await getRerouteById(id)

  const result = await db
    .update(model_reroutes)
    .set(updateData)
    .where(eq(model_reroutes.id, id))
    .returning()

  // Invalidate cache for old and new source model names
  if (current) {
    await invalidateRerouteCache(current.source_model_name)
  }
  if (sourceModelName && sourceModelName !== current?.source_model_name) {
    await invalidateRerouteCache(sourceModelName)
  }

  return result[0] as ModelReroute || null
}

// 删除重路由规则
export async function deleteReroute(id: string): Promise<boolean> {
  // Get current record for cache invalidation
  const current = await getRerouteById(id)

  const result = await db
    .delete(model_reroutes)
    .where(eq(model_reroutes.id, id))
    .returning({ id: model_reroutes.id })

  if (current) {
    await invalidateRerouteCache(current.source_model_name)
  }

  return result.length > 0
}

// 切换重路由规则的激活状态
export async function toggleRerouteStatus(id: string): Promise<ModelReroute | null> {
  // Get current record for cache invalidation
  const current = await getRerouteById(id)

  const result = await db
    .update(model_reroutes)
    .set({
      is_active: sql`NOT is_active`,
      updated_at: sql`NOW()`,
    })
    .where(eq(model_reroutes.id, id))
    .returning()

  if (current) {
    await invalidateRerouteCache(current.source_model_name)
  }

  return result[0] as ModelReroute || null
}

// 获取重路由统计信息
export async function getRerouteStats(): Promise<{
  totalReroutes: number
  activeReroutes: number
  inactiveReroutes: number
}> {
  const totalResult = await db
    .select({ count: count() })
    .from(model_reroutes)

  const activeResult = await db
    .select({ count: count() })
    .from(model_reroutes)
    .where(eq(model_reroutes.is_active, true))

  const inactiveResult = await db
    .select({ count: count() })
    .from(model_reroutes)
    .where(eq(model_reroutes.is_active, false))

  return {
    totalReroutes: Number(totalResult[0]?.count || 0),
    activeReroutes: Number(activeResult[0]?.count || 0),
    inactiveReroutes: Number(inactiveResult[0]?.count || 0),
  }
}

// 检测重路由循环（配置时使用）
// 检查如果添加 sourceModel -> targetModel 的路由，是否会造成循环
export async function checkRerouteLoop(
  sourceModel: string,
  targetModel: string,
  excludeId?: string // 用于更新时排除当前记录
): Promise<{ hasLoop: boolean; loopPath?: string[] }> {
  const visited = new Set<string>()
  const path: string[] = [sourceModel]
  const MAX_DEPTH = 20

  // 从 targetModel 开始追踪，看是否能回到 sourceModel
  let currentModel = targetModel
  let depth = 0

  while (depth < MAX_DEPTH) {
    // 如果回到了起点，说明有循环
    if (currentModel === sourceModel) {
      path.push(currentModel)
      return { hasLoop: true, loopPath: path }
    }

    // 如果已经访问过，说明有循环（但不一定包含 sourceModel）
    if (visited.has(currentModel)) {
      path.push(currentModel)
      return { hasLoop: true, loopPath: path }
    }

    visited.add(currentModel)
    path.push(currentModel)

    // 查找当前模型的活跃重路由
    const conditions = [
      eq(model_reroutes.source_model_name, currentModel),
      eq(model_reroutes.is_active, true),
    ]

    if (excludeId) {
      conditions.push(sql`${model_reroutes.id} != ${excludeId}`)
    }

    const query = await db
      .select()
      .from(model_reroutes)
      .where(and(...conditions))
      .orderBy(desc(model_reroutes.created_at))
      .limit(1)

    const nextReroute = query[0] as ModelReroute | undefined

    // 如果没有下一个路由，说明链条结束，没有循环
    if (!nextReroute) {
      return { hasLoop: false }
    }

    currentModel = nextReroute.target_model_name
    depth++
  }

  // 超过最大深度，视为循环
  return { hasLoop: true, loopPath: path }
}

// 解析模型（执行时使用）- 沿着重路由链解析，检测循环
// 结果通过 Redis 缓存（TTL 5分钟），避免每次请求都查询 DB
export async function resolveModelWithLoopDetection(
  modelName: string
): Promise<{ finalModel: string; hasLoop: boolean; loopPath?: string[] }> {
  console.log(`[MODEL-REROUTE] Starting resolution for: "${modelName}"`)

  // Check Redis cache first
  try {
    const redis = getRedis()
    const cacheKey = `${REROUTE_CACHE_PREFIX}:${modelName}`
    const cached = await redis.get(cacheKey)
    if (cached) {
      const result = JSON.parse(cached)
      console.log(`[MODEL-REROUTE] Cache hit for "${modelName}" -> "${result.finalModel}"`)
      return result
    }
  } catch (cacheError) {
    console.error("[MODEL-REROUTE] Cache read error:", cacheError)
  }

  const visited = new Set<string>()
  const path: string[] = []
  const MAX_DEPTH = 20

  let currentModel = modelName
  let depth = 0

  while (depth < MAX_DEPTH) {
    path.push(currentModel)

    // 如果已经访问过，说明有循环
    if (visited.has(currentModel)) {
      console.log(`[MODEL-REROUTE] Loop detected at depth ${depth}: "${currentModel}" already visited`)
      console.log(`[MODEL-REROUTE] Final: "${currentModel}", path=[${path.join(' -> ')}], hasLoop=true`)
      return { finalModel: currentModel, hasLoop: true, loopPath: path }
    }

    visited.add(currentModel)

    // 查找当前模型的活跃重路由
    const reroute = await getActiveRerouteForModel(currentModel)
    console.log(`[MODEL-REROUTE] Step ${depth}: "${currentModel}" -> reroute=${reroute?.target_model_name || 'none'}`)

    // 如果没有重路由，返回当前模型
    if (!reroute) {
      console.log(`[MODEL-REROUTE] Final: "${currentModel}", path=[${path.join(' -> ')}], hasLoop=false`)
      const result = { finalModel: currentModel, hasLoop: false, loopPath: path }

      // Cache the successful resolution
      try {
        const redis = getRedis()
        const cacheKey = `${REROUTE_CACHE_PREFIX}:${modelName}`
        await redis.set(cacheKey, JSON.stringify(result), "EX", REROUTE_CACHE_TTL)
      } catch (cacheError) {
        console.error("[MODEL-REROUTE] Cache write error:", cacheError)
      }

      return result
    }

    currentModel = reroute.target_model_name
    depth++
  }

  // 超过最大深度，视为循环
  console.log(`[MODEL-REROUTE] Max depth exceeded, treating as loop`)
  console.log(`[MODEL-REROUTE] Final: "${currentModel}", path=[${path.join(' -> ')}], hasLoop=true`)
  return { finalModel: currentModel, hasLoop: true, loopPath: path }
}

// ============================================================
// 默认模型映射管理（SDK虚拟名称）
// ============================================================

/**
 * 获取默认模型映射列表
 *
 * Stage 5: model template / group lookup now comes from the catalog
 * (`packages/db/src/model-catalog/`). We resolve each reroute's
 * `target_model_name` against either the model name (group projection) or a
 * binding (`gpt-4o@openai`). If the catalog has no match we drop the entry —
 * orphaned reroutes don't show up as default mappings.
 *
 * @param modelType - 可选的模型类型过滤
 * @returns 默认模型映射数组
 */
export async function getDefaultModelMappings(
  modelType?: 'text' | 'image' | 'transcription' | '3d'
): Promise<import('../types').DefaultModelMapping[]> {
  const rows = await db
    .select({
      reroute_id: model_reroutes.id,
      source_model_name: model_reroutes.source_model_name,
      target_model_name: model_reroutes.target_model_name,
    })
    .from(model_reroutes)
    .where(
      and(
        eq(model_reroutes.reroute_type, 'default_models'),
        eq(model_reroutes.is_active, true),
      ),
    )
    .orderBy(model_reroutes.source_model_name)

  // Build catalog lookup tables for O(1) resolution per reroute row.
  const modelByName = new Map(ALL_MODELS.map((m) => [m.modelName, m]))
  const bindingByModelName = new Map<string, ReturnType<typeof listAllResolvedBindings>[number]>()
  for (const rb of listAllResolvedBindings()) {
    // First binding wins — matches "pick first active template" semantics
    // from the legacy SQL. Stable across reads because listAllResolvedBindings()
    // returns the catalog's declared order.
    if (!bindingByModelName.has(rb.model.modelName)) {
      bindingByModelName.set(rb.model.modelName, rb)
    }
  }

  const mappings: import('../types').DefaultModelMapping[] = []
  for (const r of rows) {
    const model = modelByName.get(r.target_model_name)
    if (!model) {
      // target_model_name doesn't resolve to any catalog model — skip.
      continue
    }
    if (modelType && model.modelType !== modelType) continue

    const rb = bindingByModelName.get(model.modelName)
    if (!rb) {
      // Model has no resolved bindings (shouldn't happen — defineModel
      // requires at least one). Skip defensively.
      continue
    }
    const template = projectBinding(rb)
    mappings.push({
      virtualName: r.source_model_name,
      templateName: r.target_model_name,
      rerouteId: r.reroute_id,
      template,
    })
  }

  return mappings
}

/**
 * 创建默认模型映射
 * @param virtualName - SDK中使用的虚拟名称（如 chat-model）
 * @param templateName - 指向的模板名称
 * @param createdBy - 创建人ID
 * @param reason - 可选的说明
 */
export async function createDefaultModelMapping(
  virtualName: string,
  templateName: string,
  createdBy: string,
  reason?: string
): Promise<ModelReroute> {
  // 检查虚拟名称是否已被使用（任何类型的reroute）
  const existing = await db
    .select()
    .from(model_reroutes)
    .where(
      and(
        eq(model_reroutes.source_model_name, virtualName),
        eq(model_reroutes.is_active, true)
      )
    )

  if (existing.length > 0) {
    throw new Error(`模型名称 "${virtualName}" 已被占用`)
  }

  // Stage 5: target must resolve against the catalog.
  if (!ALL_MODELS.some((m) => m.modelName === templateName)) {
    throw new Error(`模型组或模板 "${templateName}" 不存在或未激活`)
  }

  return await createReroute(
    virtualName,
    templateName,
    reason || '默认模型映射',
    createdBy,
    true,
    'default_models'
  )
}

/**
 * 更新默认模型映射（切换指向的模板）
 * @param rerouteId - 重路由规则ID
 * @param newTemplateName - 新的模板名称
 */
export async function updateDefaultModelMapping(
  rerouteId: string,
  newTemplateName: string
): Promise<ModelReroute> {
  // Stage 5: target must resolve against the catalog.
  if (!ALL_MODELS.some((m) => m.modelName === newTemplateName)) {
    throw new Error(`模型组或模板 "${newTemplateName}" 不存在或未激活`)
  }

  // Get current record for cache invalidation
  const current = await getRerouteById(rerouteId)

  const result = await db
    .update(model_reroutes)
    .set({
      target_model_name: newTemplateName,
      updated_at: sql`NOW()`,
    })
    .where(
      and(
        eq(model_reroutes.id, rerouteId),
        eq(model_reroutes.reroute_type, 'default_models')
      )
    )
    .returning()

  if (result.length === 0) {
    throw new Error('默认模型映射不存在')
  }

  // Invalidate reroute cache for the source model
  if (current) {
    await invalidateRerouteCache(current.source_model_name)
  }

  return result[0] as ModelReroute
}

/**
 * 删除默认模型映射
 * @param rerouteId - 重路由规则ID
 */
export async function deleteDefaultModelMapping(rerouteId: string): Promise<boolean> {
  // Get current record for cache invalidation
  const current = await getRerouteById(rerouteId)

  const result = await db
    .delete(model_reroutes)
    .where(
      and(
        eq(model_reroutes.id, rerouteId),
        eq(model_reroutes.reroute_type, 'default_models')
      )
    )
    .returning({ id: model_reroutes.id })

  // Invalidate reroute cache for the source model
  if (current) {
    await invalidateRerouteCache(current.source_model_name)
  }

  return result.length > 0
}
