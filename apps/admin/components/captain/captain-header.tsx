"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronRight, Shield } from "lucide-react"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Separator,
  SidebarTrigger,
} from "@playkit/ui"

const TITLE_MAP: Record<string, string> = {
  "": "管理概览",
  games: "游戏管理",
  logs: "系统日志",
  activity: "活动运营",
  models: "平台模型",
  "default-models": "默认模型",
  "sdk-versions": "SDK 版本",
  keys: "密钥库",
  users: "用户管理",
  organizations: "组织管理",
  tickets: "工单管理",
  reroutes: "模型重路由",
  failover: "熔断与降级",
  notifications: "系统通知",
  "registered-clients": "注册客户端",
}

function humanize(segment: string): string {
  return TITLE_MAP[segment] ?? segment
}

export function CaptainHeader() {
  const pathname = usePathname() || "/"
  const segments = pathname.split("/").filter(Boolean)

  const crumbs: { label: string; href: string | null }[] = [
    { label: "管理控制台", href: segments.length ? "/" : null },
  ]
  let acc = ""
  segments.forEach((seg, i) => {
    acc += `/${seg}`
    const isLast = i === segments.length - 1
    crumbs.push({ label: humanize(seg), href: isLast ? null : acc })
  })

  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex flex-1 items-center gap-2 px-3">
        <SidebarTrigger />
        <Separator orientation="vertical" className="h-4" />
        <Breadcrumb>
          <BreadcrumbList>
            {crumbs.map((c, i) => (
              <React.Fragment key={`${c.label}-${i}`}>
                <BreadcrumbItem>
                  {i === 0 ? (
                    c.href ? (
                      <BreadcrumbLink asChild>
                        <Link href={c.href} className="flex items-center gap-2">
                          <Shield className="h-4 w-4 text-red-600" />
                          <span className="font-semibold">{c.label}</span>
                        </Link>
                      </BreadcrumbLink>
                    ) : (
                      <BreadcrumbPage className="flex items-center gap-2">
                        <Shield className="h-4 w-4 text-red-600" />
                        <span className="font-semibold">{c.label}</span>
                      </BreadcrumbPage>
                    )
                  ) : c.href ? (
                    <BreadcrumbLink asChild>
                      <Link href={c.href}>{c.label}</Link>
                    </BreadcrumbLink>
                  ) : (
                    <BreadcrumbPage>{c.label}</BreadcrumbPage>
                  )}
                </BreadcrumbItem>
                {i < crumbs.length - 1 ? (
                  <BreadcrumbSeparator>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </BreadcrumbSeparator>
                ) : null}
              </React.Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  )
}
