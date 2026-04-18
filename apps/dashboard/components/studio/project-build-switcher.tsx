"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ScrollArea,
  Separator,
  cn,
} from "@playkit/ui"
import {
  Check,
  ChevronsUpDown,
  FolderKanban,
  Package,
  Plus,
} from "lucide-react"
import {
  buildScopeUrl,
  parseScope,
  resolveScope,
  type StudioScope,
} from "@/lib/studio/scope"

/**
 * Shape passed from the RSC layout. Mirrors `getTitlesWithGamesByOwner`,
 * but flattened to only fields the switcher renders. Keeps the client bundle
 * free of any db/schema imports.
 */
export type ProjectOption = {
  id: string
  name: string
  builds: BuildOption[]
}

export type BuildOption = {
  id: string
  name: string
  /** `games.channel_type` — displayed as a subtle caption. */
  channelType: string | null
}

interface Props {
  projects: ProjectOption[]
}

/**
 * Project / Build switcher shown in the studio header.
 *
 * Behaviour:
 *   - Current selection is derived from `?project=&build=` on the URL.
 *   - If the URL's scope is missing or invalid, we resolve defaults from the
 *     projects list and `router.replace` so the URL always matches render.
 *   - Changing either value uses `router.replace` on the *current* pathname,
 *     preserving any other query params.
 */
export function ProjectBuildSwitcher({ projects }: Props) {
  const t = useTranslations("studio.scope")
  const router = useRouter()
  const pathname = usePathname() ?? "/"
  const searchParams = useSearchParams()

  const [projectOpen, setProjectOpen] = React.useState(false)
  const [buildOpen, setBuildOpen] = React.useState(false)

  const requested = React.useMemo(
    () => parseScope(searchParams ?? new URLSearchParams()),
    [searchParams],
  )
  const resolved = React.useMemo(
    () => resolveScope(projects, requested),
    [projects, requested],
  )

  // Keep URL in sync with resolved scope. We only write when the URL is
  // out-of-date to avoid redirect loops on intentional path changes.
  React.useEffect(() => {
    if (!resolved) return
    const sameProject = requested.projectId === resolved.projectId
    const sameBuild =
      requested.buildId === resolved.buildId ||
      (!requested.buildId && resolved.buildId === null)
    if (sameProject && sameBuild) return
    const extras: Record<string, string> = {}
    searchParams?.forEach((value, key) => {
      if (key === "project" || key === "build") return
      extras[key] = value
    })
    router.replace(buildScopeUrl(pathname, resolved, extras), { scroll: false })
  }, [pathname, requested, resolved, router, searchParams])

  const currentProject = resolved
    ? projects.find((p) => p.id === resolved.projectId)
    : undefined
  const currentBuild = currentProject && resolved?.buildId
    ? currentProject.builds.find((b) => b.id === resolved.buildId)
    : undefined

  const navigateToScope = React.useCallback(
    (next: StudioScope) => {
      const extras: Record<string, string> = {}
      searchParams?.forEach((value, key) => {
        if (key === "project" || key === "build") return
        extras[key] = value
      })
      router.replace(buildScopeUrl(pathname, next, extras), { scroll: false })
    },
    [pathname, router, searchParams],
  )

  // No projects at all → render a "create project" prompt.
  if (projects.length === 0) {
    return (
      <Button
        asChild
        variant="outline"
        size="sm"
        className="h-7 gap-1.5 px-2 text-[12px]"
      >
        <Link href="/new">
          <Plus className="h-3.5 w-3.5" />
          <span>{t("createProject")}</span>
        </Link>
      </Button>
    )
  }

  return (
    <div className="flex items-center gap-1">
      {/* Project picker */}
      <Popover open={projectOpen} onOpenChange={setProjectOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 max-w-[10rem] gap-1.5 px-2 text-[12px] font-medium"
            aria-label={t("selectProject")}
          >
            <FolderKanban className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">
              {currentProject?.name ?? t("selectProject")}
            </span>
            <ChevronsUpDown className="h-3 w-3 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-0">
          <div className="px-3 pb-1.5 pt-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {t("projectLabel")}
          </div>
          <ScrollArea className="max-h-64">
            <ul className="py-1">
              {projects.map((p) => {
                const active = p.id === resolved?.projectId
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setProjectOpen(false)
                        const nextBuildId = p.builds[0]?.id ?? null
                        navigateToScope({ projectId: p.id, buildId: nextBuildId })
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] hover:bg-muted",
                        active && "bg-muted",
                      )}
                    >
                      <Check
                        className={cn(
                          "h-3.5 w-3.5 shrink-0",
                          active ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <span className="flex-1 truncate">{p.name}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {p.builds.length}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </ScrollArea>
          <Separator />
          <div className="p-1">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="h-7 w-full justify-start gap-2 text-[12px]"
            >
              <Link href="/new" onClick={() => setProjectOpen(false)}>
                <Plus className="h-3.5 w-3.5" />
                {t("createProject")}
              </Link>
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      <span className="text-muted-foreground/50">/</span>

      {/* Build picker */}
      <Popover open={buildOpen} onOpenChange={setBuildOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 max-w-[10rem] gap-1.5 px-2 text-[12px] font-medium"
            aria-label={t("selectBuild")}
            disabled={!currentProject}
          >
            <Package className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">
              {currentBuild?.name ?? t("selectBuild")}
            </span>
            <ChevronsUpDown className="h-3 w-3 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-0">
          <div className="px-3 pb-1.5 pt-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {t("buildLabel")}
          </div>
          {currentProject && currentProject.builds.length > 0 ? (
            <ScrollArea className="max-h-64">
              <ul className="py-1">
                {currentProject.builds.map((b) => {
                  const active = b.id === resolved?.buildId
                  return (
                    <li key={b.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setBuildOpen(false)
                          navigateToScope({
                            projectId: currentProject.id,
                            buildId: b.id,
                          })
                        }}
                        className={cn(
                          "flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] hover:bg-muted",
                          active && "bg-muted",
                        )}
                      >
                        <Check
                          className={cn(
                            "h-3.5 w-3.5 shrink-0",
                            active ? "opacity-100" : "opacity-0",
                          )}
                        />
                        <span className="flex-1 truncate">{b.name}</span>
                        {b.channelType ? (
                          <span className="shrink-0 rounded bg-muted px-1 text-[10px] text-muted-foreground">
                            {b.channelType}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </ScrollArea>
          ) : (
            <div className="px-3 py-3 text-[12px] text-muted-foreground">
              {t("noBuilds")}
            </div>
          )}
          <Separator />
          <div className="p-1">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="h-7 w-full justify-start gap-2 text-[12px]"
              disabled={!currentProject}
            >
              <Link
                href={
                  currentProject
                    ? `/new?project=${encodeURIComponent(currentProject.id)}`
                    : "/new"
                }
                onClick={() => setBuildOpen(false)}
              >
                <Plus className="h-3.5 w-3.5" />
                {t("createBuild")}
              </Link>
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
