/**
 * Owner ID utilities for multi-tenant support
 *
 * Determines the current "owner" context based on Clerk's organization feature.
 * - If user has an active organization: returns org_xxx
 * - If user is in personal workspace: returns user_xxx (their user ID)
 */

import { auth } from '@clerk/nextjs/server'

export interface OwnerContext {
  ownerId: string        // org_xxx or user_xxx
  userId: string         // Always the current user's ID
  orgId: string | null   // org_xxx if in organization context, null otherwise
  orgRole: string | null // Organization role: "org:admin" or "org:member", null if personal workspace
  isOrganization: boolean
}

/**
 * Get the current owner context
 *
 * @returns OwnerContext with ownerId (for data ownership) and related info
 * @throws Error if user is not authenticated
 */
export async function getOwnerContext(): Promise<OwnerContext> {
  const { userId, orgId, orgRole } = await auth()

  if (!userId) {
    throw new Error("Unauthorized")
  }

  // If user has an active organization, use orgId as owner
  // Otherwise, use userId (personal workspace)
  const ownerId = orgId || userId
  const isOrganization = !!orgId

  return {
    ownerId,
    userId,
    orgId: orgId || null,
    orgRole: orgRole || null,
    isOrganization,
  }
}

/**
 * Check if the current user has access to a resource owned by the given ownerId
 *
 * Access is granted if:
 * - ownerId matches the user's active organization
 * - ownerId matches the user's personal workspace (their userId)
 *
 * @param resourceOwnerId - The owner ID of the resource to check
 * @returns true if user has access
 */
export async function hasOwnerAccess(resourceOwnerId: string): Promise<boolean> {
  const { ownerId } = await getOwnerContext()
  return ownerId === resourceOwnerId
}

/**
 * Require owner access to a resource
 *
 * @param resourceOwnerId - The owner ID of the resource
 * @throws Error if user doesn't have access
 */
export async function requireOwnerAccess(resourceOwnerId: string): Promise<OwnerContext> {
  const context = await getOwnerContext()

  if (context.ownerId !== resourceOwnerId) {
    throw new Error("Access denied: not the owner of this resource")
  }

  return context
}
