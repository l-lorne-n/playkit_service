# 权限系统改进建议

## 当前问题
- `requireRole()` 需要手动列出所有允许的角色，容易遗漏 super_admin
- `hasMinimumRole()` 只返回布尔值，不提供用户信息
- 两种方式混用导致权限检查不一致

## 建议的改进方案

### 方案1: 改进 requireRole 支持最小权限级别
```typescript
export const requireRole = async (
  allowedRolesOrMinimum: Roles[] | { minimum: Roles }
): Promise<{ userId: string; userRole: Roles }> => {
  const { userId, sessionClaims } = await auth()
  
  if (!userId) {
    throw new Error("Unauthorized")
  }

  const userRole = sessionClaims?.metadata?.role || 'player'
  
  let hasPermission = false
  
  if (Array.isArray(allowedRolesOrMinimum)) {
    // 精确角色匹配（保持向后兼容）
    hasPermission = allowedRolesOrMinimum.includes(userRole)
  } else {
    // 最小权限级别检查
    const roleHierarchy: Record<Roles, number> = {
      'player': 1, 'developer': 2, 'maintainer': 3,
      'administrator': 4, 'super_admin': 5, 'creator': 6
    }
    const userLevel = roleHierarchy[userRole]
    const requiredLevel = roleHierarchy[allowedRolesOrMinimum.minimum]
    hasPermission = userLevel >= requiredLevel
  }
  
  if (!hasPermission) {
    throw new Error("Insufficient permissions")
  }

  return { userId, userRole }
}
```

### 使用示例
```typescript
// 新的层级检查方式
const { userId } = await requireRole({ minimum: 'developer' })

// 保持向后兼容的精确匹配
const { userId } = await requireRole(['administrator', 'super_admin'])
```

### 方案2: 创建专门的 requireMinimumRole 函数
```typescript
export const requireMinimumRole = async (minimumRole: Roles): Promise<{
  userId: string
  userRole: Roles
}> => {
  const { userId, sessionClaims } = await auth()
  
  if (!userId) {
    throw new Error("Unauthorized")
  }

  const userRole = sessionClaims?.metadata?.role || 'player'
  
  const roleHierarchy: Record<Roles, number> = {
    'player': 1, 'developer': 2, 'maintainer': 3,
    'administrator': 4, 'super_admin': 5, 'creator': 6
  }
  
  const userLevel = roleHierarchy[userRole]
  const requiredLevel = roleHierarchy[minimumRole]
  
  if (userLevel < requiredLevel) {
    throw new Error("Insufficient permissions")
  }
  
  return { userId, userRole }
}
```

## 推荐的迁移策略

1. **短期**：继续修复现有的 requireRole 调用，确保包含 super_admin
2. **中期**：引入 requireMinimumRole，在新代码中使用
3. **长期**：逐步迁移现有代码到新的权限检查方式

## 好处
- 减少权限配置错误
- 自动支持权限层级
- 代码更简洁易读
- 避免遗漏高级权限用户