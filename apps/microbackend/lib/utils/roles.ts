export type { Roles } from "@playkit/auth"
export {
  checkPlatformRole,
  hasAnyPlatformRole,
  getCurrentPlatformRole,
  hasMinimumPlatformRole,
  requirePlatformRole,
  canAccessDashboard,
  canManageAllGames,
  getPlatformRoleLevel,
} from "@playkit/auth/server"
