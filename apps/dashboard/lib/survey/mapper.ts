/**
 * 问卷答案到用户属性的映射逻辑
 *
 * 将问卷的 JSONB 答案转换为 users 表中的功能性属性
 * 注意：experience_level 和 primary_use_case 仅存储在 user_survey_responses 中用于统计
 *       只有 preferred_engine 会映射到 users 表（影响 SDK 下载中心排序）
 */

import type { SurveyResponsesV1 } from "@playkit/db"
import type { UserPreferences } from "@playkit/db"

/**
 * 将问卷答案转换为用户偏好
 * 只提取影响产品功能的字段（preferred_engine）
 */
export function mapSurveyToPreferences(responses: SurveyResponsesV1): UserPreferences {
  return {
    preferred_engine: responses.engine_preference || null,
  }
}

/**
 * 验证问卷答案是否完整
 * 至少需要填写 occupation 和 engine_preference
 */
export function isSurveyComplete(responses: SurveyResponsesV1): boolean {
  return !!(responses.occupation && responses.engine_preference)
}

/**
 * 获取问卷答案的完成度百分比
 */
export function getSurveyCompletionPercentage(responses: SurveyResponsesV1): number {
  const fields = [
    responses.occupation,
    responses.engine_preference,
    responses.experience_years,
    responses.ai_purpose,
    responses.referral_source,
  ]

  const filledCount = fields.filter(f => f !== undefined && f !== null).length
  return Math.round((filledCount / fields.length) * 100)
}
