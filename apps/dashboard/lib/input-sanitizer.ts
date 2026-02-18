/**
 * 输入清理和验证工具
 * 防止SQL注入和其他安全风险
 */

/**
 * 清理搜索输入，移除潜在的SQL注入字符
 */
export function sanitizeSearchInput(input: string): string {
  if (!input || typeof input !== "string") {
    return ""
  }

  // 移除SQL特殊字符，只保留字母数字、空格、连字符、@符号和点号
  // 这些是用户名和游戏名中常见的安全字符
  const cleaned = input
    .replace(/[^\w\s\-@.]/g, "") // 移除特殊字符
    .trim() // 去除首尾空格
    .substring(0, 100) // 限制长度为100字符

  return cleaned
}

/**
 * 验证排序字段是否在允许列表中
 */
export function validateSortField(field: string | undefined, allowedFields: string[]): string {
  if (!field || !allowedFields.includes(field)) {
    return allowedFields[0] // 返回默认字段
  }
  return field
}

/**
 * 验证排序顺序
 */
export function validateSortOrder(order: string | undefined): "ASC" | "DESC" {
  return order === "ASC" ? "ASC" : "DESC"
}

/**
 * 验证分页参数
 */
export function validatePaginationParams(page: number, limit: number) {
  const validPage = Math.max(1, Math.min(Math.floor(page) || 1, 1000))
  const validLimit = Math.max(1, Math.min(Math.floor(limit) || 20, 100))
  return { page: validPage, limit: validLimit }
}

/**
 * 验证UUID格式
 */
export function isValidUUID(uuid: string): boolean {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  return uuidRegex.test(uuid)
}

/**
 * 清理用户ID输入
 */
export function sanitizeUserId(userId: string): string {
  if (!userId || typeof userId !== "string") {
    return ""
  }

  // 用户ID通常是UUID或者特定格式，只保留字母数字和连字符
  return userId.replace(/[^\w-]/g, "").substring(0, 50)
}
