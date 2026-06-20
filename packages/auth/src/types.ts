// Role type definitions
export type Roles = 'player' | 'developer' | 'maintainer' | 'administrator' | 'super_admin' | 'creator'

export type UserRole = Roles

// Role hierarchy levels
export const ROLE_HIERARCHY: Record<Roles, number> = {
  'player': 1,
  'developer': 2,
  'maintainer': 3,
  'administrator': 4,
  'super_admin': 5,
  'creator': 6
}

/**
 * Authorization hierarchy after the player/developer identity merge.
 *
 * Clerk may continue to store either legacy role value, but both represent the
 * same baseline product identity. Administrative role-management screens may
 * still use ROLE_HIERARCHY to display the historical values separately.
 */
export const AUTHORIZATION_ROLE_HIERARCHY: Record<Roles, number> = {
  'player': 2,
  'developer': 2,
  'maintainer': 3,
  'administrator': 4,
  'super_admin': 5,
  'creator': 6
}

export function platformRoleAllowed(
  actualRole: Roles,
  allowedRoles: readonly Roles[],
): boolean {
  const actualLevel = AUTHORIZATION_ROLE_HIERARCHY[actualRole]
  return allowedRoles.some(
    (allowedRole) =>
      AUTHORIZATION_ROLE_HIERARCHY[allowedRole] === actualLevel,
  )
}

export function platformRoleAtLeast(
  actualRole: Roles,
  minimumRole: Roles,
): boolean {
  return (
    AUTHORIZATION_ROLE_HIERARCHY[actualRole] >=
    AUTHORIZATION_ROLE_HIERARCHY[minimumRole]
  )
}

export function getAuthorizationRoleLevel(role: Roles): number {
  return AUTHORIZATION_ROLE_HIERARCHY[role]
}

// Clerk JWT session claims extension
declare global {
  interface CustomJwtSessionClaims {
    metadata: {
      role?: Roles
    }
  }
}
