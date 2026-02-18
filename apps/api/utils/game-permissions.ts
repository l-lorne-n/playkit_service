import type { Roles } from '@playkit/auth/server'
import { getGameById } from '@playkit/db'
import { ERROR_CODES } from '@playkit/common/errors'
import { canManageGame, canDeleteGame } from './org-permissions'

// 游戏访问类型定义
export type GameAccessType = 'read' | 'write' | 'admin' | 'delete'

// 权限检查结果接口
export interface PermissionCheckResult {
  allowed: boolean
  errorCode?: string
  errorMessage?: string
  statusCode?: number
}

// 组织上下文接口（用于组织内权限检查）
export interface OrgContext {
  orgRole: string | null  // 组织角色: "org:admin" 或 "org:member"
  userId: string          // 当前用户ID（用于判断是否为游戏创建者）
}

// 游戏实体接口（从数据库返回）
interface Game {
  id: string
  user_id: string  // @deprecated - use owner_id for ownership checks
  owner_id?: string | null  // Organization ID (org_xxx) or user ID (user_xxx)
  created_by?: string | null  // User who created the game (for audit)
  is_suspended: boolean
  is_hosted: boolean
  name: string
  [key: string]: any
}

/**
 * 统一的角色权限级别检查
 * 权限级别: player < developer < maintainer < administrator < super_admin < creator
 */
export const getRoleLevel = (role: Roles): number => {
  const roleHierarchy: Record<Roles, number> = {
    'player': 1,
    'developer': 2,
    'maintainer': 3,
    'administrator': 4,
    'super_admin': 5,
    'creator': 6
  }
  return roleHierarchy[role] || 1
}

/**
 * 检查角色是否有管理员权限（可以管理所有游戏）
 */
export const hasAdminGameAccess = (role: Roles): boolean => {
  return ['administrator', 'super_admin', 'creator'].includes(role)
}

/**
 * 检查角色是否有维护者权限（可以查看所有游戏但不能修改）
 */
export const hasMaintainerAccess = (role: Roles): boolean => {
  return getRoleLevel(role) >= getRoleLevel('maintainer')
}

/**
 * 检查游戏是否可以被修改（未暂停且未托管）
 */
export const checkGameModifiable = (game: Game): PermissionCheckResult => {
  if (game.is_suspended) {
    return {
      allowed: false,
      errorCode: ERROR_CODES.GAME_SUSPENDED,
      errorMessage: "Game is suspended. Cannot perform this operation.",
      statusCode: 403
    }
  }
  
  if (game.is_hosted) {
    return {
      allowed: false,
      errorCode: ERROR_CODES.GAME_HOSTED,
      errorMessage: "Game is hosted by the platform. Cannot perform this operation.",
      statusCode: 403
    }
  }
  
  return { allowed: true }
}

/**
 * 检查用户/组织是否拥有游戏
 * @param game - 游戏对象
 * @param ownerId - 组织ID (org_xxx) 或用户ID (user_xxx)
 */
export const checkGameOwnership = (game: Game, ownerId: string): boolean => {
  // Use owner_id for ownership check, fallback to user_id for backward compatibility
  return game.owner_id === ownerId || (!game.owner_id && game.user_id === ownerId)
}

/**
 * 统一的游戏访问权限检查
 * @param gameId 游戏ID
 * @param ownerId 组织ID (org_xxx) 或用户ID (user_xxx)
 * @param userRole 用户角色（平台角色）
 * @param accessType 访问类型
 * @param orgContext 组织上下文（可选，用于组织内权限检查）
 * @returns 权限检查结果和游戏对象
 */
export const requireGameAccess = async (
  gameId: string,
  ownerId: string,
  userRole: Roles,
  accessType: GameAccessType,
  orgContext?: OrgContext
): Promise<{
  result: PermissionCheckResult
  game?: Game
}> => {
  try {
    // 1. 获取游戏对象
    let game: Game | null = null

    if (hasAdminGameAccess(userRole)) {
      // 管理员可以访问任何游戏，不需要owner过滤
      game = await getGameById(gameId)
    } else {
      // 普通用户/组织只能访问自己的游戏
      game = await getGameById(gameId, ownerId)
    }

    if (!game) {
      return {
        result: {
          allowed: false,
          errorCode: ERROR_CODES.GAME_NOT_FOUND,
          errorMessage: "Game not found or access denied",
          statusCode: 404
        }
      }
    }

    // 2. 根据访问类型检查权限
    switch (accessType) {
      case 'read':
        // 读取权限：游戏所有者 或 maintainer以上角色
        if (checkGameOwnership(game, ownerId) || hasMaintainerAccess(userRole)) {
          return { result: { allowed: true }, game }
        }
        break

      case 'write':
        // 写入权限：游戏所有者 或 administrator以上角色，且游戏可修改
        const canWriteOwner = checkGameOwnership(game, ownerId) || hasAdminGameAccess(userRole)
        if (!canWriteOwner) {
          return {
            result: {
              allowed: false,
              errorCode: ERROR_CODES.GAME_NOT_FOUND,
              errorMessage: "Game not found or access denied",
              statusCode: 404
            }
          }
        }

        // 组织内权限检查：org:member 只能编辑自己创建的游戏
        if (orgContext && !canManageGame(orgContext.orgRole, game.created_by, orgContext.userId)) {
          return {
            result: {
              allowed: false,
              errorCode: ERROR_CODES.DEVELOPER_ROLE_REQUIRED,
              errorMessage: "Only organization admins can edit games created by other members",
              statusCode: 403
            }
          }
        }

        // 检查游戏状态（仅对非管理员用户）
        if (!hasAdminGameAccess(userRole)) {
          const modifiableCheck = checkGameModifiable(game)
          if (!modifiableCheck.allowed) {
            return { result: modifiableCheck, game }
          }
        }

        return { result: { allowed: true }, game }

      case 'admin':
        // 管理员权限：仅administrator以上角色
        if (hasAdminGameAccess(userRole)) {
          return { result: { allowed: true }, game }
        }
        break

      case 'delete':
        // 删除权限：游戏所有者（需要游戏可修改）或 administrator以上角色
        const canDeleteOwner = checkGameOwnership(game, ownerId) || hasAdminGameAccess(userRole)
        if (!canDeleteOwner) {
          return {
            result: {
              allowed: false,
              errorCode: ERROR_CODES.GAME_NOT_FOUND,
              errorMessage: "Game not found or access denied",
              statusCode: 404
            }
          }
        }

        // 组织内权限检查：只有 org:admin 可以删除游戏
        if (orgContext && !canDeleteGame(orgContext.orgRole)) {
          return {
            result: {
              allowed: false,
              errorCode: ERROR_CODES.DEVELOPER_ROLE_REQUIRED,
              errorMessage: "Only organization admins can delete games",
              statusCode: 403
            }
          }
        }

        // 对于游戏所有者，检查游戏状态
        if (checkGameOwnership(game, ownerId) && !hasAdminGameAccess(userRole)) {
          const modifiableCheck = checkGameModifiable(game)
          if (!modifiableCheck.allowed) {
            return { result: modifiableCheck, game }
          }
        }

        return { result: { allowed: true }, game }
    }

    // 默认拒绝访问
    return {
      result: {
        allowed: false,
        errorCode: ERROR_CODES.GAME_NOT_FOUND,
        errorMessage: "Game not found or access denied",
        statusCode: 404
      }
    }

  } catch (error) {
    console.error('[PERMISSION] Error checking game access:', error)
    return {
      result: {
        allowed: false,
        errorCode: ERROR_CODES.INTERNAL_ERROR,
        errorMessage: "Internal server error",
        statusCode: 500
      }
    }
  }
}

/**
 * 便捷函数：检查游戏所有权（用于简单的所有权检查）
 * @param gameId - 游戏ID
 * @param ownerId - 组织ID (org_xxx) 或用户ID (user_xxx)
 * @param allowAdminAccess - 是否允许管理员访问
 */
export const requireGameOwnership = async (
  gameId: string,
  ownerId: string,
  allowAdminAccess = false
): Promise<{
  result: PermissionCheckResult
  game?: Game
}> => {
  try {
    const game = await getGameById(gameId, allowAdminAccess ? undefined : ownerId)

    if (!game) {
      return {
        result: {
          allowed: false,
          errorCode: ERROR_CODES.GAME_NOT_FOUND,
          errorMessage: "Game not found or access denied",
          statusCode: 404
        }
      }
    }

    if (!allowAdminAccess && !checkGameOwnership(game, ownerId)) {
      return {
        result: {
          allowed: false,
          errorCode: ERROR_CODES.GAME_NOT_FOUND,
          errorMessage: "Game not found or access denied",
          statusCode: 404
        }
      }
    }

    return { result: { allowed: true }, game }

  } catch (error) {
    console.error('[PERMISSION] Error checking game ownership:', error)
    return {
      result: {
        allowed: false,
        errorCode: ERROR_CODES.INTERNAL_ERROR,
        errorMessage: "Internal server error",
        statusCode: 500
      }
    }
  }
}

/**
 * Token管理权限检查（特殊逻辑）
 * @param gameId - 游戏ID
 * @param ownerId - 组织ID (org_xxx) 或用户ID (user_xxx)
 * @param userRole - 用户角色
 * @param operation - 操作类型
 */
export const requireTokenAccess = async (
  gameId: string,
  ownerId: string,
  userRole: Roles,
  operation: 'read' | 'write'
): Promise<{
  result: PermissionCheckResult
  game?: Game
  canAccessAllTokens?: boolean
}> => {
  const { result, game } = await requireGameAccess(gameId, ownerId, userRole, 'read')

  if (!result.allowed || !game) {
    return { result, game }
  }

  // 对于token操作的特殊权限逻辑
  const isGameOwner = checkGameOwnership(game, ownerId)
  const isAdmin = hasAdminGameAccess(userRole)
  
  if (operation === 'read') {
    // 读取：游戏所有者或管理员都可以
    return {
      result: { allowed: true },
      game,
      canAccessAllTokens: isAdmin && !isGameOwner // 管理员访问他人游戏时可以看所有tokens
    }
  } else {
    // 写入：只有游戏所有者可以，管理员不能修改他人的tokens
    if (!isGameOwner) {
      return {
        result: {
          allowed: false,
          errorCode: ERROR_CODES.GAME_NOT_FOUND,
          errorMessage: "Game not found or access denied",
          statusCode: 404
        }
      }
    }
    
    // 检查游戏状态
    const modifiableCheck = checkGameModifiable(game)
    if (!modifiableCheck.allowed) {
      return { result: modifiableCheck, game }
    }
    
    return { result: { allowed: true }, game, canAccessAllTokens: false }
  }
}