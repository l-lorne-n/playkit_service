/**
 * 通用异步生成任务数据库操作
 * 支持 3D、音频、视频等任务类型
 */

import { eq, and, inArray, desc, sql as drizzleSql, lt } from 'drizzle-orm'
import { db } from '../drizzle'
import { generation_tasks } from '../schema/schema'
import { generateUUID } from './utils'
import {
  GenerationTask,
  GenerationTaskStatus,
  GenerationTaskType,
} from '../types'

// 创建任务参数
export interface CreateTaskParams {
  taskType: GenerationTaskType
  gameId: string
  userId: string
  tokenId: string
  /**
   * Deprecated: the FK anchor was removed. Accepted for source-compat but no
   * longer written — tasks bind to the model via `modelName` (3D billing
   * re-resolves the template by model name, not this id).
   */
  templateId?: string
  modelName: string
  provider: string
  input: Record<string, any>
  pollIntervalSeconds?: number
}

// 更新任务状态参数
export interface UpdateTaskStatusParams {
  status: GenerationTaskStatus
  progress?: number
  providerTaskId?: string
  output?: Record<string, any>
  errorCode?: string
  errorMessage?: string
  completedAt?: Date
}

// 更新计费参数
export interface UpdateTaskBillingParams {
  costUsd: number
  creditCharged: number
}

/**
 * 生成任务 ID
 * 格式: gt-{type}-{uuid}
 */
export function generateTaskId(taskType: GenerationTaskType): string {
  return `gt-${taskType}-${generateUUID()}`
}

/**
 * 创建生成任务
 */
export async function createGenerationTask(
  params: CreateTaskParams
): Promise<GenerationTask> {
  const taskId = generateTaskId(params.taskType)
  const pollInterval = params.pollIntervalSeconds || 3

  const result = await db
    .insert(generation_tasks)
    .values({
      id: taskId,
      task_type: params.taskType,
      game_id: params.gameId,
      user_id: params.userId,
      token_id: params.tokenId,
      // template_id intentionally not written — the FK anchor was removed;
      // tasks bind to the model via model_name.
      model_name: params.modelName,
      provider: params.provider,
      input: params.input,
      status: 'queued',
      progress: 0,
      poll_interval_seconds: pollInterval,
    })
    .returning()

  return mapRowToTask(result[0])
}

/**
 * 获取生成任务
 */
export async function getGenerationTask(
  taskId: string
): Promise<GenerationTask | null> {
  const result = await db
    .select()
    .from(generation_tasks)
    .where(eq(generation_tasks.id, taskId))
    .limit(1)

  if (result.length === 0) {
    return null
  }

  return mapRowToTask(result[0])
}

/**
 * 获取用户的生成任务列表
 */
export async function getGenerationTasksByUser(
  userId: string,
  taskType?: GenerationTaskType,
  limit = 50
): Promise<GenerationTask[]> {
  const conditions = [eq(generation_tasks.user_id, userId)]

  if (taskType) {
    conditions.push(eq(generation_tasks.task_type, taskType))
  }

  const result = await db
    .select()
    .from(generation_tasks)
    .where(and(...conditions))
    .orderBy(desc(generation_tasks.created_at))
    .limit(limit)

  return result.map(mapRowToTask)
}

/**
 * 更新任务状态
 */
export async function updateTaskStatus(
  taskId: string,
  params: UpdateTaskStatusParams
): Promise<void> {
  const updates: any = {
    updated_at: drizzleSql`NOW()`,
  }

  if (params.status !== undefined) {
    updates.status = params.status
  }

  if (params.progress !== undefined) {
    updates.progress = params.progress
  }

  if (params.providerTaskId !== undefined) {
    updates.provider_task_id = params.providerTaskId
  }

  if (params.output !== undefined) {
    updates.output = params.output
  }

  if (params.errorCode !== undefined) {
    updates.error_code = params.errorCode
  }

  if (params.errorMessage !== undefined) {
    updates.error_message = params.errorMessage
  }

  if (params.completedAt !== undefined) {
    updates.completed_at = params.completedAt.toISOString()
  }

  await db
    .update(generation_tasks)
    .set(updates)
    .where(eq(generation_tasks.id, taskId))
}

/**
 * 更新 Provider 任务 ID
 */
export async function updateProviderTaskId(
  taskId: string,
  providerTaskId: string
): Promise<void> {
  await db
    .update(generation_tasks)
    .set({
      provider_task_id: providerTaskId,
      updated_at: drizzleSql`NOW()`,
    })
    .where(eq(generation_tasks.id, taskId))
}

/**
 * 更新任务进度和状态
 */
export async function updateTaskProgress(
  taskId: string,
  status: GenerationTaskStatus,
  progress: number,
  output?: Record<string, any>
): Promise<void> {
  const updates: any = {
    status,
    progress,
    updated_at: drizzleSql`NOW()`,
  }

  if (output) {
    updates.output = output
    if (status === 'success') {
      updates.completed_at = drizzleSql`NOW()`
    }
  }

  await db
    .update(generation_tasks)
    .set(updates)
    .where(eq(generation_tasks.id, taskId))
}

/**
 * 更新轮询时间
 */
export async function updatePollTime(taskId: string): Promise<void> {
  await db
    .update(generation_tasks)
    .set({
      last_polled_at: drizzleSql`NOW()`,
    })
    .where(eq(generation_tasks.id, taskId))
}

/**
 * 更新任务计费信息
 */
export async function updateTaskBilling(
  taskId: string,
  params: UpdateTaskBillingParams
): Promise<void> {
  await db
    .update(generation_tasks)
    .set({
      cost_usd: params.costUsd.toString(),
      credit_charged: params.creditCharged.toString(),
      billing_processed: true,
      updated_at: drizzleSql`NOW()`,
    })
    .where(eq(generation_tasks.id, taskId))
}

/**
 * 标记任务失败
 */
export async function markTaskFailed(
  taskId: string,
  errorCode: string,
  errorMessage: string
): Promise<void> {
  await db
    .update(generation_tasks)
    .set({
      status: 'failed',
      error_code: errorCode,
      error_message: errorMessage,
      updated_at: drizzleSql`NOW()`,
    })
    .where(eq(generation_tasks.id, taskId))
}

/**
 * 标记任务完成
 */
export async function markTaskSuccess(
  taskId: string,
  output: Record<string, any>
): Promise<void> {
  await db
    .update(generation_tasks)
    .set({
      status: 'success',
      progress: 100,
      output,
      completed_at: drizzleSql`NOW()`,
      updated_at: drizzleSql`NOW()`,
    })
    .where(eq(generation_tasks.id, taskId))
}

/**
 * 过期超时任务（用于 Cron 任务）
 */
export async function expireTimedOutTasks(): Promise<number> {
  const result = await db
    .update(generation_tasks)
    .set({
      status: 'expired',
      updated_at: drizzleSql`NOW()`,
    })
    .where(
      and(
        inArray(generation_tasks.status, ['queued', 'running']),
        lt(generation_tasks.expires_at, drizzleSql`NOW()`)
      )
    )
    .returning({ id: generation_tasks.id })

  return result.length
}

/**
 * 映射数据库行到 GenerationTask 类型
 */
function mapRowToTask(row: any): GenerationTask {
  return {
    id: row.id,
    task_type: row.task_type as GenerationTaskType,
    game_id: row.game_id,
    user_id: row.user_id,
    token_id: row.token_id,
    template_id: row.template_id,
    model_name: row.model_name,
    provider: row.provider,
    input: row.input || {},
    output: row.output || null,
    status: row.status as GenerationTaskStatus,
    progress: row.progress || 0,
    provider_task_id: row.provider_task_id,
    error_code: row.error_code,
    error_message: row.error_message,
    cost_usd: Number(row.cost_usd) || 0,
    credit_charged: Number(row.credit_charged) || 0,
    billing_processed: row.billing_processed || false,
    poll_interval_seconds: row.poll_interval_seconds || 3,
    last_polled_at: row.last_polled_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    completed_at: row.completed_at,
    expires_at: row.expires_at,
  }
}

// ============ 3D 特定便捷函数 ============

/**
 * 创建 3D 生成任务
 */
export async function create3DTask(
  params: Omit<CreateTaskParams, 'taskType'>
): Promise<GenerationTask> {
  return createGenerationTask({ ...params, taskType: '3d' })
}

/**
 * 获取用户的 3D 任务列表
 */
export async function get3DTasksByUser(
  userId: string,
  limit = 50
): Promise<GenerationTask[]> {
  return getGenerationTasksByUser(userId, '3d', limit)
}
