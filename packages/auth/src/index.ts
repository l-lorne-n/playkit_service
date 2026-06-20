// Auth package unified exports

// Type exports
export type { Roles, UserRole } from "./types"
export {
  ROLE_HIERARCHY,
  AUTHORIZATION_ROLE_HIERARCHY,
  platformRoleAllowed,
  platformRoleAtLeast,
  getAuthorizationRoleLevel,
} from "./types"

// Server-side functions (for API routes and server components).
// All platform-role helpers carry the `Platform` suffix to disambiguate from
// per-org role and per-game role concerns (which live in @playkit/auth/scopes).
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
  tokenAllows,
  tokenKind,
  type Scope,
  type BundleAlias,
  type AuthContext,
  type ResourceContext,
  type ScopeDenial,
  type GameRole as ScopeGameRole,
} from "./scopes"
