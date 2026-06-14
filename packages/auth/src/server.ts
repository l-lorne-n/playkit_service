import { Roles } from "./types"
import { auth } from '@clerk/nextjs/server'
import { verifyToken } from "@clerk/backend"
import { getTokenById } from "@playkit/db"
import { tokenAllows, SCOPES } from "./scopes"

// Re-export Roles for convenience
export type { Roles }

export interface AuthResult {
  success: boolean
  userId?: string
  token?: any
  error?: string
  errorCode?: string
}

/**
 * 检查当前用户是否拥有指定角色
 * 使用sessionClaims进行快速权限检查，无需额外网络请求
 */
export const checkPlatformRole = async (role: Roles): Promise<boolean> => {
  const { sessionClaims } = await auth()
  return sessionClaims?.metadata?.role === role
}

/**
 * 检查当前用户是否拥有指定角色列表中的任一角色
 */
export const hasAnyPlatformRole = async (roles: Roles[]): Promise<boolean> => {
  const { sessionClaims } = await auth()
  const userRole = sessionClaims?.metadata?.role
  return userRole ? roles.includes(userRole) : false
}

/**
 * 获取当前用户角色
 */
export const getCurrentPlatformRole = async (): Promise<Roles> => {
  const { sessionClaims } = await auth()
  return sessionClaims?.metadata?.role || 'player'
}

/**
 * 权限级别检查 - 检查用户权限是否满足最低要求
 * 权限级别: player < developer < maintainer < administrator < super_admin < creator
 */
export const hasMinimumPlatformRole = async (minimumRole: Roles): Promise<boolean> => {
  const roleHierarchy: Record<Roles, number> = {
    'player': 1,
    'developer': 2,
    'maintainer': 3,
    'administrator': 4,
    'super_admin': 5,
    'creator': 6
  }

  const userRole = await getCurrentPlatformRole()
  const userLevel = roleHierarchy[userRole]
  const requiredLevel = roleHierarchy[minimumRole]

  return userLevel >= requiredLevel
}

/**
 * 要求特定角色的装饰器函数
 * 如果用户没有权限则抛出错误
 */
export const requirePlatformRole = async (allowedRoles: Roles[]): Promise<{
  userId: string
  userRole: Roles
}> => {
  const { userId, sessionClaims } = await auth()
  
  if (!userId) {
    console.error("[SERVER] Authentication required but no user found")
    throw new Error("Unauthorized")
  }

  const userRole = sessionClaims?.metadata?.role || 'player'
  
  if (!allowedRoles.includes(userRole)) {
    console.error(`[SERVER] Access denied - user ${userId} has role ${userRole}, required: ${allowedRoles.join(", ")}`)
    throw new Error("Insufficient permissions")
  }

  return { userId, userRole }
}

// 便捷权限检查函数 - 基于新的角色权限定义
export const canAccessDashboard = async (): Promise<boolean> => {
  return await hasMinimumPlatformRole('developer')
}

export const canAccessLogs = async (): Promise<boolean> => {
  return await hasMinimumPlatformRole('administrator')
}

export const canManageAllGames = async (): Promise<boolean> => {
  // Administrator, Super_Admin, Creator 可以管理所有游戏
  return await hasMinimumPlatformRole('administrator')
}

export const canDeleteGames = async (): Promise<boolean> => {
  return await hasMinimumPlatformRole('administrator')
}

export const canViewAllGames = async (): Promise<boolean> => {
  // Maintainer 及以上可以查看所有游戏（只读）
  return await hasMinimumPlatformRole('maintainer')
}

export const canViewGameLogs = async (): Promise<boolean> => {
  return await hasMinimumPlatformRole('administrator')
}

/**
 * 检查是否有超级管理员权限（可以管理其他管理员）
 * Super_Admin: 除了不能操作其他Super_Admin和Creator外的全部权限
 * Creator: 全部权限
 */
export const hasSuperAdminAccess = async (): Promise<boolean> => {
  return await hasMinimumPlatformRole('super_admin')
}

/**
 * 检查是否可以修改用户角色
 * @param targetRole 目标用户的当前角色
 * @param newRole 要设置的新角色
 */
export const canModifyUserRole = async (targetRole: Roles, newRole?: Roles): Promise<boolean> => {
  const currentRole = await getCurrentPlatformRole()

  if (currentRole === 'creator') {
    // Creator 可以修改任何人的角色
    return true
  }

  if (currentRole === 'super_admin') {
    // Super_Admin 不能操作 Super_Admin 和 Creator
    if (['super_admin', 'creator'].includes(targetRole)) {
      return false
    }
    // Super_Admin 不能将别人提升为 Super_Admin 或 Creator
    if (newRole && ['super_admin', 'creator'].includes(newRole)) {
      return false
    }
    return true
  }

  return false
}

/**
 * 获取角色级别数字
 */
export const getPlatformRoleLevel = (role: Roles): number => {
  const roleHierarchy: Record<Roles, number> = {
    'player': 1,
    'developer': 2,
    'maintainer': 3,
    'administrator': 4,
    'super_admin': 5,
    'creator': 6
  }
  return roleHierarchy[role]
}

/**
 * 比较两个角色的级别
 * @param currentRole 当前角色
 * @param targetRole 目标角色
 * @returns 比较结果
 */
export const comparePlatformRoles = (currentRole: Roles, targetRole: Roles): {
  shouldUpgrade: boolean
  isDowngrade: boolean
  isSameOrLower: boolean
} => {
  const currentLevel = getPlatformRoleLevel(currentRole)
  const targetLevel = getPlatformRoleLevel(targetRole)

  return {
    shouldUpgrade: targetLevel > currentLevel,
    isDowngrade: targetLevel < currentLevel,
    isSameOrLower: targetLevel <= currentLevel
  }
}

// ============================================================================
// Token Authentication Middleware
// ============================================================================

/**
 * 验证Bearer Token (支持JWT和Player Token)
 */
export async function verifyBearerToken(request: Request): Promise<AuthResult> {
  try {
    const authHeader = request.headers.get("authorization")

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return {
        success: false,
        error: "Authorization header required",
        errorCode: "AUTH_MISSING_HEADER"
      }
    }

    const token = authHeader.substring(7) // Remove 'Bearer ' prefix

    // 先尝试作为Player Token验证
    try {
      const playerToken = await getTokenById(token)
      if (playerToken) {
        return {
          success: true,
          userId: playerToken.user_uuid,
          token: playerToken
        }
      }
    } catch (error) {
      // Player token验证失败，继续尝试JWT
      console.log("Player token verification failed, trying JWT:", error)
    }

    // 尝试作为JWT验证
    try {
      const payload = await verifyToken(token, {
        secretKey: process.env.CLERK_SECRET_KEY!,
      })

      return {
        success: true,
        userId: payload.sub,
        token: { type: 'jwt', payload }
      }
    } catch (error) {
      console.log("JWT verification failed:", error)
    }

    return {
      success: false,
      error: "Invalid token",
      errorCode: "AUTH_INVALID_TOKEN"
    }

  } catch (error) {
    console.error("Token verification error:", error)
    return {
      success: false,
      error: "Authentication failed",
      errorCode: "AUTH_ERROR"
    }
  }
}

/**
 * 验证Player Token (仅限Player Token)
 */
export async function verifyPlayerToken(request: Request): Promise<AuthResult> {
  try {
    const authHeader = request.headers.get("authorization")

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return {
        success: false,
        error: "Authorization header required",
        errorCode: "AUTH_MISSING_HEADER"
      }
    }

    const tokenId = authHeader.substring(7)
    const token = await getTokenById(tokenId)

    if (!token) {
      return {
        success: false,
        error: "Invalid player token",
        errorCode: "AUTH_INVALID_TOKEN"
      }
    }

    if (!tokenAllows(token, SCOPES.PLAYER_PROFILE_READ)) {
      return {
        success: false,
        error: "Only player tokens are allowed",
        errorCode: "AUTH_WRONG_TOKEN_TYPE"
      }
    }

    return {
      success: true,
      userId: token.user_uuid,
      token: token
    }

  } catch (error) {
    console.error("Player token verification error:", error)
    return {
      success: false,
      error: "Authentication failed",
      errorCode: "AUTH_ERROR"
    }
  }
}

/**
 * 验证游戏访问权限
 */
export function verifyGameAccess(token: any, gameId: string): { allowed: boolean; error?: string } {
  // 如果是游戏特定token，必须匹配gameId
  if (token.game_id !== null && token.game_id !== gameId) {
    return {
      allowed: false,
      error: "Token is not authorized for this game"
    }
  }

  // 通用token (game_id = null) 可以访问任何游戏
  return { allowed: true }
}