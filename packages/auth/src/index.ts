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

// Scope catalog — pure permission primitives. Safe to import from any runtime.
// Most consumers should import from "@playkit/auth/scopes" to make the
// dependency-free path explicit; this re-export exists for ergonomics.
export {
  SCOPES,
  BUNDLES,
  hasScope,
  requireScope,
  resolveScopes,
  expandBundle,
  isScope,
  isBundleAlias,
  type Scope,
  type BundleAlias,
  type AuthContext,
  type ResourceContext,
  type ScopeDenial,
  type GameRole as ScopeGameRole,
} from "./scopes"
