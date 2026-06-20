"use client"

export type UserRole = "player" | "developer" | "maintainer" |"super_admin"| "administrator" | "creator"

export function canAccessDashboard(role: UserRole): boolean {
  return ["player", "developer", "maintainer", "administrator","super_admin", "creator"].includes(role)
}

export function canAccessLogs(role: UserRole): boolean {
  return ["administrator","super_admin", "creator"].includes(role)
}

export function canManageAllGames(role: UserRole): boolean {
  return ["administrator","super_admin", "creator"].includes(role)
}

export function canViewAllGames(role: UserRole): boolean {
  return ["maintainer", "administrator", "super_admin", "creator"].includes(role)
}
