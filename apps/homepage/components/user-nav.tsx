"use client"

import { UserButton } from "@clerk/nextjs"
import { RoleBadge } from "@/components/role-badge"
import { Button } from "@playkit/ui/button"
import { ErrorBoundary } from "@playkit/ui/error-boundary"
import { useEffect, useState } from "react"
import { canAccessLogs, canAccessDashboard } from "@/lib/auth-client"
import type { UserRole } from "@/lib/auth-client"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTranslations } from "next-intl"
import { dashboardUrl } from "@/lib/dashboard-url"

export function UserNav() {
  const t = useTranslations("homepage.header")
  const [userRole, setUserRole] = useState<UserRole>("player")
  const pathname = usePathname()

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

  // 检查当前路径是否匹配指定路径
  const isActivePath = (path: string) => {
    return pathname === path || pathname.startsWith(path + '/')
  }

  return (
    <ErrorBoundary name="UserNav">
      <div className="flex items-center space-x-3">
        <Link href={dashboardUrl("/playerPortal")} className="hidden md:block">
          <Button
            variant={isActivePath("/playerPortal") ? "default" : "ghost"}
            size="sm"
            className={isActivePath("/playerPortal") ? "bg-blue-600 text-white hover:bg-blue-700" : ""}
          >
            {t("playerPortal")}
          </Button>
        </Link>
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
