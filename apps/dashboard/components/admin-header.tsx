"use client"

import { SidebarTrigger } from "@playkit/ui/sidebar"
import { Separator } from "@playkit/ui/separator"
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage } from "@playkit/ui/breadcrumb"
import { Badge } from "@playkit/ui/badge"
import { Shield } from "lucide-react"
import { useTranslations } from "next-intl"

export function AdminHeader() {
  const t = useTranslations("dashboard.shell.adminHeader")
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex flex-1 items-center gap-2 px-3">
        <SidebarTrigger />
        <Separator orientation="vertical" className="h-4" />
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbPage className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-red-600" />
                <span className="font-semibold">{t("title")}</span>
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

      </div>
    </header>
  )
}
