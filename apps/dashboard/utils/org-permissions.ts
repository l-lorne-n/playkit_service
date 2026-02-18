/**
 * Organization Permission Utilities
 *
 * Handles organization-internal permissions based on roles:
 * - org:admin: Full access to all organization resources
 * - org:member: Limited access, can only manage resources they created
 *
 * These permissions are for WITHIN an organization. Cross-organization
 * access is handled by owner_id checks in other utilities.
 */

// Organization role constants
export const ORG_ROLES = {
  ADMIN: 'org:admin',
  MEMBER: 'org:member',
} as const

export type OrgRole = typeof ORG_ROLES[keyof typeof ORG_ROLES] | null

/**
 * Check if the user has admin role in the organization
 */
export function isOrgAdmin(orgRole: string | null): boolean {
  return orgRole === ORG_ROLES.ADMIN
}

/**
 * Check if the user has member role in the organization
 */
export function isOrgMember(orgRole: string | null): boolean {
  return orgRole === ORG_ROLES.MEMBER
}

/**
 * Check if user can manage (edit) a game
 *
 * Rules:
 * - Personal workspace: Always can manage own games
 * - Org admin: Can manage all games in the organization
 * - Org member: Can only manage games they created
 *
 * @param orgRole - User's role in the organization (null if personal workspace)
 * @param gameCreatedBy - User ID who created the game
 * @param currentUserId - Current user's ID
 */
export function canManageGame(
  orgRole: string | null,
  gameCreatedBy: string | null | undefined,
  currentUserId: string
): boolean {
  // Personal workspace - always allowed (ownership already verified)
  if (!orgRole) {
    return true
  }

  // Org admin can manage all games
  if (isOrgAdmin(orgRole)) {
    return true
  }

  // Org member can only manage games they created
  return gameCreatedBy === currentUserId
}

/**
 * Check if user can delete a game
 *
 * Rules:
 * - Personal workspace: Can delete own games
 * - Org admin: Can delete any game in the organization
 * - Org member: Cannot delete games (even ones they created)
 *
 * @param orgRole - User's role in the organization (null if personal workspace)
 */
export function canDeleteGame(orgRole: string | null): boolean {
  // Personal workspace - always allowed (ownership already verified)
  if (!orgRole) {
    return true
  }

  // Only org admins can delete games
  return isOrgAdmin(orgRole)
}

/**
 * Check if user can manage organization wallet (recharge, view transactions)
 *
 * Rules:
 * - Personal workspace: Always can manage own wallet
 * - Org admin: Can manage organization wallet
 * - Org member: Cannot manage organization wallet
 *
 * @param orgRole - User's role in the organization (null if personal workspace)
 */
export function canManageOrgWallet(orgRole: string | null): boolean {
  // Personal workspace - always allowed
  if (!orgRole) {
    return true
  }

  // Only org admins can manage wallet
  return isOrgAdmin(orgRole)
}

/**
 * Check if user can view organization wallet balance
 *
 * Rules:
 * - All organization members can view balance (for cost awareness)
 * - Personal workspace: Always can view own wallet
 *
 * @param orgRole - User's role in the organization (null if personal workspace)
 */
export function canViewWalletBalance(orgRole: string | null): boolean {
  // Everyone can view balance
  return true
}

/**
 * Check if user can create games in the organization
 *
 * Rules:
 * - Personal workspace: Always can create
 * - All org members (admin and member): Can create games
 *
 * @param orgRole - User's role in the organization (null if personal workspace)
 */
export function canCreateGame(orgRole: string | null): boolean {
  // Everyone can create games
  return true
}

/**
 * Check if user can manage API tokens for a game
 *
 * Rules:
 * - Personal workspace: Can manage own tokens
 * - Org admin: Can manage all tokens
 * - Org member: Can only manage tokens for games they created
 *
 * @param orgRole - User's role in the organization (null if personal workspace)
 * @param gameCreatedBy - User ID who created the game
 * @param currentUserId - Current user's ID
 */
export function canManageGameTokens(
  orgRole: string | null,
  gameCreatedBy: string | null | undefined,
  currentUserId: string
): boolean {
  // Same rules as managing games
  return canManageGame(orgRole, gameCreatedBy, currentUserId)
}

/**
 * Check if user can view organization member list
 *
 * Rules:
 * - Personal workspace: N/A
 * - All org members: Can view member list
 *
 * @param orgRole - User's role in the organization (null if personal workspace)
 */
export function canViewOrgMembers(orgRole: string | null): boolean {
  // Must be in an organization
  return orgRole !== null
}

/**
 * Check if user can manage organization settings
 *
 * Rules:
 * - Personal workspace: N/A
 * - Org admin: Can manage settings
 * - Org member: Cannot manage settings
 *
 * @param orgRole - User's role in the organization (null if personal workspace)
 */
export function canManageOrgSettings(orgRole: string | null): boolean {
  return isOrgAdmin(orgRole)
}

/**
 * Get a human-readable description of the user's permission level
 */
export function getPermissionLevel(orgRole: string | null): string {
  if (!orgRole) {
    return 'Personal Workspace Owner'
  }
  if (isOrgAdmin(orgRole)) {
    return 'Organization Admin'
  }
  return 'Organization Member'
}
