/**
 * 用户问卷答案管理模块
 *
 * 管理用户问卷答案，使用 JSONB 存储灵活的问卷响应
 */

import { eq, and, sql, count, gt } from "drizzle-orm"
import { db } from "../drizzle"
import { user_survey_responses } from "../schema/schema"

// 问卷答案类型定义
export interface UserSurveyResponse {
  id: string
  user_id: string
  survey_version: string
  responses: SurveyResponsesV1
  is_complete: boolean
  completed_at: string | null
  skipped_at: string | null
  skip_count: number
  created_at: string
}

// v1 版本问卷答案结构
export interface SurveyResponsesV1 {
  occupation?: 'student' | 'indie_developer' | 'developer' | 'enterprise' | 'planner'
  engine_preference?: 'unity' | 'godot' | 'unreal' | 'javascript'
  experience_years?: number
  ai_purpose?: Array<'embed_npc' | 'dialogue' | 'new_gameplay' | 'other'>
  referral_source?: 'xiaohongshu' | 'friend' | 'class' | 'other'
}

// 问卷状态
export interface SurveyStatus {
  hasResponse: boolean
  isComplete: boolean
  skipCount: number
  version: string
}

const CURRENT_VERSION = 'v1'

/**
 * 获取用户当前版本的问卷状态
 */
export async function getSurveyStatus(userId: string): Promise<SurveyStatus> {
  const result = await db
    .select({
      is_complete: user_survey_responses.is_complete,
      skip_count: user_survey_responses.skip_count,
      survey_version: user_survey_responses.survey_version,
    })
    .from(user_survey_responses)
    .where(
      and(
        eq(user_survey_responses.user_id, userId),
        eq(user_survey_responses.survey_version, CURRENT_VERSION)
      )
    )

  const response = result[0]

  if (!response) {
    return {
      hasResponse: false,
      isComplete: false,
      skipCount: 0,
      version: CURRENT_VERSION,
    }
  }

  return {
    hasResponse: true,
    isComplete: response.is_complete,
    skipCount: response.skip_count,
    version: response.survey_version,
  }
}

/**
 * 获取用户的问卷答案
 */
export async function getSurveyResponse(userId: string): Promise<UserSurveyResponse | null> {
  const result = await db
    .select()
    .from(user_survey_responses)
    .where(
      and(
        eq(user_survey_responses.user_id, userId),
        eq(user_survey_responses.survey_version, CURRENT_VERSION)
      )
    )

  return (result[0] as UserSurveyResponse) || null
}

/**
 * 保存问卷答案（创建或更新）
 */
export async function saveSurveyResponse(
  userId: string,
  responses: SurveyResponsesV1,
  isComplete: boolean = false
): Promise<UserSurveyResponse> {
  const result = await db
    .insert(user_survey_responses)
    .values({
      user_id: userId,
      survey_version: CURRENT_VERSION,
      responses: responses,
      is_complete: isComplete,
      completed_at: isComplete ? sql`CURRENT_TIMESTAMP` : null,
    })
    .onConflictDoUpdate({
      target: [user_survey_responses.user_id, user_survey_responses.survey_version],
      set: {
        responses: responses,
        is_complete: isComplete,
        completed_at: sql`CASE
          WHEN ${isComplete} AND ${user_survey_responses.completed_at} IS NULL
          THEN CURRENT_TIMESTAMP
          ELSE ${user_survey_responses.completed_at}
        END`,
      },
    })
    .returning()

  return result[0] as UserSurveyResponse
}

/**
 * 标记问卷为跳过
 */
export async function markSurveySkipped(userId: string): Promise<UserSurveyResponse> {
  const result = await db
    .insert(user_survey_responses)
    .values({
      user_id: userId,
      survey_version: CURRENT_VERSION,
      responses: {},
      skipped_at: sql`CURRENT_TIMESTAMP`,
      skip_count: 1,
    })
    .onConflictDoUpdate({
      target: [user_survey_responses.user_id, user_survey_responses.survey_version],
      set: {
        skipped_at: sql`CURRENT_TIMESTAMP`,
        skip_count: sql`${user_survey_responses.skip_count} + 1`,
      },
    })
    .returning()

  return result[0] as UserSurveyResponse
}

/**
 * 完成问卷并标记为完成
 */
export async function completeSurvey(
  userId: string,
  responses: SurveyResponsesV1
): Promise<UserSurveyResponse> {
  return saveSurveyResponse(userId, responses, true)
}

/**
 * 获取问卷统计信息
 */
export async function getSurveyStats(): Promise<{
  totalResponses: number
  completedCount: number
  skippedCount: number
  completionRate: number
}> {
  const result = await db
    .select({
      total: count(),
      completed: sql<number>`COUNT(*) FILTER (WHERE ${user_survey_responses.is_complete} = true)`,
      skipped: sql<number>`COUNT(*) FILTER (WHERE ${user_survey_responses.skip_count} > 0)`,
    })
    .from(user_survey_responses)
    .where(eq(user_survey_responses.survey_version, CURRENT_VERSION))

  const stats = result[0]
  const total = Number(stats.total) || 0
  const completed = Number(stats.completed) || 0
  const skipped = Number(stats.skipped) || 0

  return {
    totalResponses: total,
    completedCount: completed,
    skippedCount: skipped,
    completionRate: total > 0 ? (completed / total) * 100 : 0,
  }
}

/**
 * 获取各问卷字段的统计分布
 */
export async function getSurveyFieldStats(): Promise<{
  occupation: Record<string, number>
  enginePreference: Record<string, number>
  referralSource: Record<string, number>
}> {
  const result = await db
    .select({
      responses: user_survey_responses.responses,
    })
    .from(user_survey_responses)
    .where(
      and(
        eq(user_survey_responses.survey_version, CURRENT_VERSION),
        eq(user_survey_responses.is_complete, true)
      )
    )

  const occupation: Record<string, number> = {}
  const enginePreference: Record<string, number> = {}
  const referralSource: Record<string, number> = {}

  for (const row of result) {
    const resp = row.responses as SurveyResponsesV1

    if (resp.occupation) {
      occupation[resp.occupation] = (occupation[resp.occupation] || 0) + 1
    }
    if (resp.engine_preference) {
      enginePreference[resp.engine_preference] = (enginePreference[resp.engine_preference] || 0) + 1
    }
    if (resp.referral_source) {
      referralSource[resp.referral_source] = (referralSource[resp.referral_source] || 0) + 1
    }
  }

  return { occupation, enginePreference, referralSource }
}
