export {}

// 项目的角色类型定义
export type Roles = 'player' | 'developer' | 'maintainer' | 'administrator' | 'super_admin' | 'creator'

declare global {
  interface CustomJwtSessionClaims {
    metadata: {
      role?: Roles
    }
  }
}