"use client"

import { platformRoleAtLeast, type Roles } from "./types"

export type UserRole = Roles

export function canAccessDashboard(role: UserRole): boolean {
  return platformRoleAtLeast(role, "developer")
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
