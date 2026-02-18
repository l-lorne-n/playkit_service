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

// Clerk JWT session claims extension
declare global {
  interface CustomJwtSessionClaims {
    metadata: {
      role?: Roles
    }
  }
}
