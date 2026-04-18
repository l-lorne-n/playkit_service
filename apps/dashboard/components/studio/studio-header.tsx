"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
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
import { ChevronRight } from "lucide-react"
import { CommandPaletteTrigger } from "./command-palette"
import {
  ProjectBuildSwitcher,
  type ProjectOption,
} from "./project-build-switcher"
import { buildScopeUrl, parseScope } from "@/lib/studio/scope"

const LABEL_KEY_BY_SEGMENT: Record<string, string> = {
  ai: "sidebar.aiStudio",
  configure: "sidebar.group.configure",
  auth: "sidebar.configure.auth",
  safety: "sidebar.configure.safety",
  notifications: "sidebar.configure.notifications",
  monetize: "sidebar.group.monetize",
  mode: "sidebar.monetize.mode",
  iap: "sidebar.monetize.iap",
  currency: "sidebar.monetize.currency",
  gifts: "sidebar.monetize.gifts",
  observe: "sidebar.group.observe",
  logs: "sidebar.observe.logs",
  activity: "sidebar.observe.activity",
  spend: "sidebar.observe.spend",
  sdk: "sidebar.sdk",
  support: "sidebar.support",
  wallet: "sidebar.account.wallet",
  org: "sidebar.account.org",
  settings: "sidebar.account.settings",
}

interface Props {
  projects: ProjectOption[]
}

export function StudioHeader({ projects }: Props) {
  const t = useTranslations("studio")
  const pathname = usePathname() ?? "/"
  const searchParams = useSearchParams()
  const segments = pathname.split("/").filter(Boolean)

  // Preserve scope when clicking breadcrumb links.
  const scope = React.useMemo(
    () => parseScope(searchParams ?? new URLSearchParams()),
    [searchParams],
  )
  const withScope = React.useCallback(
    (href: string) => buildScopeUrl(href, scope),
    [scope],
  )

  const crumbs = [
    { label: t("sidebar.brand"), href: segments.length ? "/ai" : null },
    ...segments.map((seg, i) => {
      const isLast = i === segments.length - 1
      const key = LABEL_KEY_BY_SEGMENT[seg]
      const acc = `/${segments.slice(0, i + 1).join("/")}`
      return {
        label: key ? t(key) : seg,
        href: isLast ? null : acc,
      }
    }),
  ]

  return (
    <header className="sticky top-0 z-10 flex h-10 shrink-0 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <SidebarTrigger />
      <Separator orientation="vertical" className="h-4" />

      <ProjectBuildSwitcher projects={projects} />

      <Separator orientation="vertical" className="h-4" />

      {/* Mobile: single-line horizontal scroll so long breadcrumbs don't wrap. */}
      <div className="min-w-0 flex-1 overflow-x-auto scrollbar-hide">
        <Breadcrumb>
          <BreadcrumbList className="flex-nowrap whitespace-nowrap">
            {crumbs.map((c, i) => (
              <React.Fragment key={`${c.label}-${i}`}>
                <BreadcrumbItem>
                  {c.href ? (
                    <BreadcrumbLink asChild>
                      <Link href={withScope(c.href)} className="text-[13px]">
                        {c.label}
                      </Link>
                    </BreadcrumbLink>
                  ) : (
                    <BreadcrumbPage className="text-[13px]">
                      {c.label}
                    </BreadcrumbPage>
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

      <CommandPaletteTrigger />
    </header>
  )
}
