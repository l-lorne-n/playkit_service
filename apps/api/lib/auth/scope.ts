/**
 * Token Scope 定义和验证工具
 *
 * Scopes:
 * - player:play: 玩家游玩游戏、调用 AI 功能
 * - developer:full: 开发者完整权限（后端服务、Unity 编辑器）
 */

import { TokenScope } from '@playkit/db'

// Re-export TokenScope for convenience
export type { TokenScope }

// Scope 定义
export const SCOPES = {
  PLAYER_PLAY: 'player:play' as const,
  DEVELOPER_FULL: 'developer:full' as const,
} as const

// Scope 元数据
export const SCOPE_METADATA: Record<TokenScope, {
  name: string
  description: string
  tokenType: 'player' | 'developer'
  requiresOwnership: boolean  // 是否需要验证游戏所有者
}> = {
  'player:play': {
    name: '游戏游玩',
    description: '使用游戏内的 AI 功能和玩家服务',
    tokenType: 'player',
    requiresOwnership: false,
  },
  'developer:full': {
    name: '开发者权限',
    description: '完整的开发者权限，包括后端 API 调用和游戏配置访问',
    tokenType: 'developer',
    requiresOwnership: true,
  },
}

/**
 * 验证 scope 字符串是否有效
 */
export function isValidScope(scope: string): scope is TokenScope {
  return scope === SCOPES.PLAYER_PLAY || scope === SCOPES.DEVELOPER_FULL
}

/**
 * 获取 token 类型对应的默认 scope
 */
export function getDefaultScope(tokenType: 'player' | 'developer'): TokenScope {
  return tokenType === 'developer' ? SCOPES.DEVELOPER_FULL : SCOPES.PLAYER_PLAY
}

/**
 * 检查 scope 是否需要验证游戏所有者
 */
export function requiresOwnership(scope: TokenScope): boolean {
  return SCOPE_METADATA[scope].requiresOwnership
}

/**
 * 获取 scope 对应的 token 类型
 */
export function getTokenTypeForScope(scope: TokenScope): 'player' | 'developer' {
  return SCOPE_METADATA[scope].tokenType
}

/**
 * 验证 token 的 scope 是否满足所需权限
 *
 * 权限层级：
 * - developer:full 包含所有权限
 * - player:play 只包含玩家权限
 */
export function verifyScopeAccess(
  tokenScope: TokenScope | null,
  requiredScope: TokenScope
): { allowed: boolean; error?: string } {
  // 无 scope 的 token（旧 token）默认允许
  if (!tokenScope) {
    return { allowed: true }
  }

  // developer:full 包含所有权限
  if (tokenScope === SCOPES.DEVELOPER_FULL) {
    return { allowed: true }
  }

  // 精确匹配
  if (tokenScope === requiredScope) {
    return { allowed: true }
  }

  return {
    allowed: false,
    error: `Insufficient scope. Required: ${requiredScope}, Got: ${tokenScope}`,
  }
}

/**
 * 检查 token 是否有调用 AI API 的权限
 * player:play 和 developer:full 都可以调用
 */
export function canCallAIAPI(scope: TokenScope | null): boolean {
  if (!scope) return true  // 旧 token 兼容
  return scope === SCOPES.PLAYER_PLAY || scope === SCOPES.DEVELOPER_FULL
}

/**
 * 检查 token 是否有开发者权限
 */
export function hasDeveloperAccess(scope: TokenScope | null): boolean {
  if (!scope) return false
  return scope === SCOPES.DEVELOPER_FULL
}
