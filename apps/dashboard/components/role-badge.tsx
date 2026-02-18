"use client"

import { Badge } from "@playkit/ui/badge"
import { getRoleColor, getRoleLabel } from "@/utils/role-helpers"
import { ErrorBoundary } from "@playkit/ui/error-boundary"
import type { UserRole } from "@/lib/auth-client"

interface RoleBadgeProps {
  role: UserRole
}

export function RoleBadge({ role }: RoleBadgeProps) {
  return (
    <ErrorBoundary name={`RoleBadge-${role}`}>
      <Badge className={getRoleColor(role)}>
        {getRoleLabel(role)}
      </Badge>
    </ErrorBoundary>
  )
}
