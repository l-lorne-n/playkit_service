"use client"

import * as React from "react"
import {
  platformRoleAllowed,
  platformRoleAtLeast,
  type Roles,
} from "@playkit/auth/types"

type CanProps = {
  role: Roles
  min?: Roles
  allow?: Roles[]
  fallback?: React.ReactNode
  children: React.ReactNode
}

export function Can({ role, min, allow, fallback = null, children }: CanProps) {
  let ok = true
  if (allow) ok = platformRoleAllowed(role, allow)
  else if (min) ok = platformRoleAtLeast(role, min)
  return <>{ok ? children : fallback}</>
}
