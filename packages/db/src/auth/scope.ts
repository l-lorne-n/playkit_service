/**
 * Token Scope 定义和验证工具
 *
 * Scopes:
 * - player:play: 玩家游玩游戏、调用 AI 功能
 * - developer:full: 开发者完整权限（后端服务、Unity 编辑器）
 */

import { TokenScope } from '../types'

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

// Note: dashboard / gateway action gating goes through `@playkit/auth/scopes`
// (hasScope / requireScope). The helpers above (SCOPES / SCOPE_METADATA /
// isValidScope / getDefaultScope / getTokenTypeForScope / requiresOwnership)
// stay here because they're part of the OAuth + device-auth flow's contract
// for validating SDK init scope bundle names. They are NOT a gating layer.
