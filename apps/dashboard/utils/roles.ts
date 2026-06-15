/**
 * Platform-role helpers.
 *
 * These previously lived here as a byte-for-byte copy of the helpers in
 * `@playkit/auth` (packages/auth/src/server.ts). Consolidated to the single
 * shared implementation; this module is kept only as the `@/utils/roles`
 * import path that existing dashboard callers already use.
 *
 * Imports from the `@playkit/auth/server` subpath (not the package barrel) so
 * no client-only code is pulled into server modules.
 */
export {
  checkPlatformRole,
  hasAnyPlatformRole,
  getCurrentPlatformRole,
  hasMinimumPlatformRole,
  requirePlatformRole,
  canAccessDashboard,
  canAccessLogs,
  canManageAllGames,
  canDeleteGames,
  canViewAllGames,
  canViewGameLogs,
  hasSuperAdminAccess,
  canModifyUserRole,
  getPlatformRoleLevel,
  comparePlatformRoles,
} from "@playkit/auth/server"
