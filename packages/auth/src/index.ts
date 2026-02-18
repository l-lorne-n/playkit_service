// Auth package unified exports

// Type exports
export type { Roles, UserRole } from "./types"
export { ROLE_HIERARCHY } from "./types"

// Server-side functions (for API routes and server components)
export {
  checkRole,
  hasAnyRole,
  getCurrentRole,
  hasMinimumRole,
  requireRole,
  canAccessDashboard,
  canAccessLogs,
  canManageAllGames,
  canDeleteGames,
  canViewAllGames,
  canViewGameLogs,
  hasSuperAdminAccess,
  canModifyUserRole,
  getRoleLevel,
  compareRoles,
} from "./server"

// Client-side exports
export * from "./client"
