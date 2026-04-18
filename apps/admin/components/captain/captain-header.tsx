"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronRight, Moon, Shield, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Button,
  Separator,
  SidebarTrigger,
} from "@playkit/ui"

import { TITLE_MAP } from "@/lib/nav-config"

function humanize(segment: string): string {
  const mapped = TITLE_MAP[segment]
  if (mapped) return mapped
  // UUID-like or pure numeric ID segments -> show "详情"
  if (/^[0-9a-f-]{20,}$/i.test(segment) || /^\d+$/.test(segment)) {
    return "详情"
  }
  return segment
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
      <div className="ml-auto flex items-center gap-2 px-3">
        <ThemeToggleButton />
      </div>
    </header>
  )
}

function ThemeToggleButton() {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)
  React.useEffect(() => setMounted(true), [])

  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-8 w-8"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      aria-label="切换暗色模式"
    >
      {mounted && theme === "dark" ? (
        <Sun className="h-4 w-4" />
      ) : (
        <Moon className="h-4 w-4" />
      )}
    </Button>
  )
}
