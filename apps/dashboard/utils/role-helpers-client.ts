// 客户端角色帮助函数
// 这些函数不依赖服务器端API，可以在客户端组件中使用

import { Roles } from '@/types/globals'

/**
 * 获取角色级别数字（客户端版本）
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
 * 比较两个角色的级别（客户端版本）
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

/**
 * 获取当前用户角色（从Clerk用户对象）
 */
export const getCurrentRoleFromUser = (user: any): Roles => {
  return user?.publicMetadata?.role || 'player'
}