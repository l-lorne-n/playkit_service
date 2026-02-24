/**
 * Token Scope definitions and validation
 *
 * Scopes:
 * - player:play: Player gameplay, AI features
 * - developer:full: Full developer permissions (backend services, Unity editor)
 */

import { TokenScope } from '@playkit/db'

export type { TokenScope }

export const SCOPES = {
  PLAYER_PLAY: 'player:play' as const,
  DEVELOPER_FULL: 'developer:full' as const,
} as const

export const SCOPE_METADATA: Record<TokenScope, {
  name: string
  description: string
  tokenType: 'player' | 'developer'
  requiresOwnership: boolean
}> = {
  'player:play': {
    name: 'Game Play',
    description: 'Use in-game AI features and player services',
    tokenType: 'player',
    requiresOwnership: false,
  },
  'developer:full': {
    name: 'Developer Access',
    description: 'Full developer permissions including backend API calls and game configuration',
    tokenType: 'developer',
    requiresOwnership: true,
  },
}

export function isValidScope(scope: string): scope is TokenScope {
  return scope === SCOPES.PLAYER_PLAY || scope === SCOPES.DEVELOPER_FULL
}

export function getDefaultScope(tokenType: 'player' | 'developer'): TokenScope {
  return tokenType === 'developer' ? SCOPES.DEVELOPER_FULL : SCOPES.PLAYER_PLAY
}

export function requiresOwnership(scope: TokenScope): boolean {
  return SCOPE_METADATA[scope].requiresOwnership
}

export function getTokenTypeForScope(scope: TokenScope): 'player' | 'developer' {
  return SCOPE_METADATA[scope].tokenType
}

export function verifyScopeAccess(
  tokenScope: TokenScope | null,
  requiredScope: TokenScope
): { allowed: boolean; error?: string } {
  if (!tokenScope) return { allowed: true }
  if (tokenScope === SCOPES.DEVELOPER_FULL) return { allowed: true }
  if (tokenScope === requiredScope) return { allowed: true }
  return {
    allowed: false,
    error: `Insufficient scope. Required: ${requiredScope}, Got: ${tokenScope}`,
  }
}

export function canCallAIAPI(scope: TokenScope | null): boolean {
  if (!scope) return true
  return scope === SCOPES.PLAYER_PLAY || scope === SCOPES.DEVELOPER_FULL
}

export function hasDeveloperAccess(scope: TokenScope | null): boolean {
  if (!scope) return false
  return scope === SCOPES.DEVELOPER_FULL
}
