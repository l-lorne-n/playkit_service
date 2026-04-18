"use client"

import * as React from "react"
import { ROLE_HIERARCHY, type Roles } from "@playkit/auth/types"

type CanProps = {
  role: Roles
  min?: Roles
  allow?: Roles[]
  fallback?: React.ReactNode
  children: React.ReactNode
}

export function Can({ role, min, allow, fallback = null, children }: CanProps) {
  let ok = true
  if (allow) ok = allow.includes(role)
  else if (min) ok = ROLE_HIERARCHY[role] >= ROLE_HIERARCHY[min]
  return <>{ok ? children : fallback}</>
}
