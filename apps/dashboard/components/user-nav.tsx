"use client"

import { UserButton } from "@clerk/nextjs"
import { RoleBadge } from "@/components/role-badge"
import { ErrorBoundary } from "@playkit/ui"
import { useEffect, useState } from "react"
import type { UserRole } from "@/lib/auth-client"

export function UserNav() {
  const [userRole, setUserRole] = useState<UserRole>("player")

  useEffect(() => {
    // 获取用户角色
    const fetchUserRole = async () => {
      try {
        const response = await fetch("/api/user/role")
        if (response.ok) {
          const data = await response.json()
          setUserRole(data.role)
        }
      } catch (error) {
        console.error("获取用户角色失败:", error)
      }
    }

    fetchUserRole()
  }, [])

  return (
    <ErrorBoundary name="UserNav">
      <div className="flex items-center space-x-3">
        {/* <ErrorBoundary name={`RoleBadge-UserNav-${userRole}`}>
          <RoleBadge role={userRole} />
        </ErrorBoundary> */}
        <UserButton
          appearance={{
            elements: {
              avatarBox: "h-8 w-8",
            },
          }}
        />
      </div>
    </ErrorBoundary>
  )
}
