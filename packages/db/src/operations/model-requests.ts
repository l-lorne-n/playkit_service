// 模型呼唤请求数据库操作
import { db } from "../drizzle"
import { model_requests } from "../schema/schema"
import { eq, and, desc, sql, gte } from "drizzle-orm"

export interface ModelRequest {
  id: string
  user_id: string
  model_id: string
  model_name: string
  model_type: string | null
  is_custom: boolean
  reason: string | null
  created_at: string
}

/**
 * 创建模型呼唤请求
 */
export async function createModelRequest(data: {
  user_id: string
  model_id: string
  model_name: string
  model_type?: string | null
  is_custom?: boolean
  reason?: string | null
}): Promise<ModelRequest> {
  const result = await db
    .insert(model_requests)
    .values({
      user_id: data.user_id,
      model_id: data.model_id,
      model_name: data.model_name,
      model_type: data.model_type ?? null,
      is_custom: data.is_custom ?? false,
      reason: data.reason ?? null,
    })
    .returning()

  return result[0] as ModelRequest
}

/**
 * 获取用户最近3天内的模型呼唤数量
 */
export async function getUserRecentRequestCount(userId: string): Promise<number> {
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)

  const result = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(model_requests)
    .where(
      and(
        eq(model_requests.user_id, userId),
        gte(model_requests.created_at, threeDaysAgo.toISOString())
      )
    )

  return parseInt(String(result[0]?.count ?? 0)) || 0
}

/**
 * 检查用户是否可以提交新的模型呼唤请求
 * 规则：最近3天内最多提交4个
 */
export async function canUserSubmitRequest(userId: string): Promise<{ allowed: boolean; remainingCount: number }> {
  const count = await getUserRecentRequestCount(userId)
  const maxRequests = 4
  return {
    allowed: count < maxRequests,
    remainingCount: Math.max(0, maxRequests - count)
  }
}

/**
 * 获取所有模型呼唤请求（管理员用）
 */
export async function getAllModelRequests(options?: {
  limit?: number
  offset?: number
}): Promise<{ requests: ModelRequest[]; total: number }> {
  const limit = options?.limit || 50
  const offset = options?.offset || 0

  const [requests, countResult] = await Promise.all([
    db
      .select()
      .from(model_requests)
      .orderBy(desc(model_requests.created_at))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(model_requests)
  ])

  return {
    requests: requests as ModelRequest[],
    total: parseInt(String(countResult[0]?.count ?? 0)) || 0
  }
}

/**
 * 获取用户的模型呼唤请求
 */
export async function getUserModelRequests(userId: string): Promise<ModelRequest[]> {
  const result = await db
    .select()
    .from(model_requests)
    .where(eq(model_requests.user_id, userId))
    .orderBy(desc(model_requests.created_at))

  return result as ModelRequest[]
}

