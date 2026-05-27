import "server-only"

import { clerkClient } from "@clerk/nextjs/server"
import {
  getGameById,
  getGameMembership,
  listGameMembers,
  type GameMember,
  type GameRole,
} from "@playkit/db"

export interface MemberWithUser {
  membership: GameMember
  user: {
    id: string
    firstName: string | null
    lastName: string | null
    primaryEmail: string | null
    imageUrl: string | null
  } | null
}

export interface OrgMemberCandidate {
  userId: string
  firstName: string | null
  lastName: string | null
  primaryEmail: string | null
  imageUrl: string | null
}

export interface MembersBootstrap {
  gameId: string
  gameName: string
  myRole: GameRole | null
  ownerId: string
  isOrganization: boolean
  members: MemberWithUser[]
  /** Org members **not yet** in this game — candidates for invite. */
  inviteCandidates: OrgMemberCandidate[]
}

/**
 * Load everything the Members page needs in one shot.
 *
 * Resolves:
 *  - the game itself (404 if not found)
 *  - all current game_members rows
 *  - Clerk user details for each member (avatar / name / email)
 *  - if in org context: org members NOT yet in game_members → candidates
 *
 * Authorisation is handled by the page (it checks `myRole` + orgRole before
 * rendering). This loader just fetches; do not call it without auth gating.
 */
export async function loadMembersBootstrap(params: {
  gameId: string
  userId: string
  ownerId: string
  orgId: string | null
}): Promise<MembersBootstrap | null> {
  const { gameId, userId, ownerId, orgId } = params

  const game = await getGameById(gameId)
  if (!game) return null

  // Hard owner-scope check — never expose a foreign-owned game.
  const gameOwner = game.owner_id ?? game.user_id
  if (gameOwner !== ownerId) return null

  const [memberships, myRole] = await Promise.all([
    listGameMembers(gameId),
    getGameMembership(gameId, userId),
  ])

  const clerk = await clerkClient()

  // Fetch user details for each membership.
  const memberUserIds = memberships.map((m) => m.user_id)
  const userMap = new Map<string, MemberWithUser["user"]>()
  if (memberUserIds.length > 0) {
    try {
      const userList = await clerk.users.getUserList({
        userId: memberUserIds,
        limit: Math.max(memberUserIds.length, 10),
      })
      for (const u of userList.data) {
        userMap.set(u.id, {
          id: u.id,
          firstName: u.firstName,
          lastName: u.lastName,
          primaryEmail: u.primaryEmailAddress?.emailAddress ?? null,
          imageUrl: u.imageUrl ?? null,
        })
      }
    } catch {
      // Clerk lookup failure shouldn't break the page — just show user IDs.
    }
  }
  const members: MemberWithUser[] = memberships.map((m) => ({
    membership: m,
    user: userMap.get(m.user_id) ?? null,
  }))

  // Invite candidates: org members not yet in this game. Personal workspaces
  // (no orgId) have no other users to invite — return empty.
  let inviteCandidates: OrgMemberCandidate[] = []
  if (orgId) {
    try {
      const orgMembers = await clerk.organizations.getOrganizationMembershipList({
        organizationId: orgId,
        limit: 100,
      })
      const existingIds = new Set(memberUserIds)
      inviteCandidates = orgMembers.data
        .filter((om) => om.publicUserData && !existingIds.has(om.publicUserData.userId))
        .map((om) => ({
          userId: om.publicUserData!.userId,
          firstName: om.publicUserData!.firstName ?? null,
          lastName: om.publicUserData!.lastName ?? null,
          primaryEmail: om.publicUserData!.identifier ?? null,
          imageUrl: om.publicUserData!.imageUrl ?? null,
        }))
    } catch {
      // Org member API failure → invite UI just shows the manual-email path.
    }
  }

  return {
    gameId,
    gameName: game.name,
    myRole,
    ownerId,
    isOrganization: Boolean(orgId),
    members,
    inviteCandidates,
  }
}
