import { auth, currentUser } from "@clerk/nextjs/server"
import { platformRoleAllowed } from "@playkit/auth"

export type UserRole = "player" | "developer" | "maintainer" | "super_admin" | "administrator" | "creator"

export async function getCurrentPlatformRole(): Promise<UserRole> {
  const user = await currentUser()
  if (!user) return "player"

  const role = user.publicMetadata?.role as string
  if (["developer", "maintainer", "administrator","super_admin", "creator"].includes(role)) {
    return role as UserRole
  }

  return "player"
}

export async function requirePlatformRole(allowedRoles: UserRole[]) {
  const { userId } = await auth()
  if (!userId) {
    console.error("[SERVER] Authentication required but no user found")
    throw new Error("Unauthorized")
  }

  const userRole = await getCurrentPlatformRole()
  if (!platformRoleAllowed(userRole, allowedRoles)) {
    console.error(`[SERVER] Access denied - user ${userId} has role ${userRole}, required: ${allowedRoles.join(", ")}`)
    throw new Error("Insufficient permissions")
  }

  return { userId, userRole }
}

export function canAccessDashboard(role: UserRole): boolean {
  return ["player", "developer", "maintainer", "administrator","super_admin", "creator"].includes(role)
}

export function canAccessLogs(role: UserRole): boolean {
  return ["administrator", "super_admin", "creator"].includes(role)
}

export function canManageAllGames(role: UserRole): boolean {
  return ["administrator","super_admin", "creator"].includes(role)
}

export function canViewAllGames(role: UserRole): boolean {
  return ["maintainer", "administrator","super_admin", "creator"].includes(role)
}
