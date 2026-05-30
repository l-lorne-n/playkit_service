import { auth } from '@clerk/nextjs/server'

export type Roles = 'player' | 'developer' | 'maintainer' | 'administrator' | 'super_admin' | 'creator'

/**
 * 检查当前用户是否拥有指定角色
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
  return userRole ? roles.includes(userRole as Roles) : false
}

/**
 * 获取当前用户角色
 */
export const getCurrentPlatformRole = async (): Promise<Roles> => {
  const { sessionClaims } = await auth()
  return (sessionClaims?.metadata?.role as Roles) || 'player'
}

/**
 * 权限级别检查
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
 * 要求特定角色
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

  const userRole = (sessionClaims?.metadata?.role as Roles) || 'player'

  if (!allowedRoles.includes(userRole)) {
    console.error(`[SERVER] Access denied - user ${userId} has role ${userRole}, required: ${allowedRoles.join(", ")}`)
    throw new Error("Insufficient permissions")
  }

  return { userId, userRole }
}

export const canAccessDashboard = async (): Promise<boolean> => {
  return await hasMinimumPlatformRole('developer')
}

export const canManageAllGames = async (): Promise<boolean> => {
  return await hasMinimumPlatformRole('administrator')
}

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
