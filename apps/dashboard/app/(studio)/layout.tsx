import { notFound, redirect } from "next/navigation"
import { requireRole } from "@playkit/auth/server"
import { getTitlesWithGamesByOwner } from "@playkit/db"
import { ErrorBoundary, SidebarInset, SidebarProvider } from "@playkit/ui"
import { StudioSidebar } from "@/components/studio/studio-sidebar"
import { StudioHeader } from "@/components/studio/studio-header"
import { CommandPaletteProvider } from "@/components/studio/command-palette"
import type { ProjectOption } from "@/components/studio/project-build-switcher"

/**
 * 新版 PlayKit Studio 外壳：任务驱动侧栏 + 紧凑面包屑顶栏 + Cmd+K。
 *
 * 这一层负责拉 Projects (titles) + Builds (games) 列表并传给 client-side
 * `<ProjectBuildSwitcher>`。当前 scope 的实际解析交给 switcher：它读取
 * `?project=&build=` 并在缺失时调用 `router.replace` 回写默认值，这样对任何
 * pathname（/ai、/configure/auth、/sdk、…）行为统一。
 *
 * 每个需要 buildId 的 page（如 /ai/page.tsx）自行读取 searchParams.build。
 */
export default async function StudioLayout({
  children,
}: {
  children: React.ReactNode
}) {
  let userId: string
  try {
    const auth = await requireRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    userId = auth.userId
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "Unauthorized") {
        redirect("/sign-in")
      }
      if (error.message === "Insufficient permissions") {
        notFound()
      }
    }
    throw error
  }

  // Owner id convention: the personal workspace uses the Clerk user id as
  // `titles.owner_id`. Once org support lands this will come from the session.
  const titles = await getTitlesWithGamesByOwner(userId).catch(() => [])

  const projects: ProjectOption[] = titles.map((t) => ({
    id: t.id,
    name: t.name,
    builds: (t.games ?? []).map((g) => ({
      id: g.id,
      name: g.name,
      channelType: (g as { channel_type?: string | null }).channel_type ?? null,
    })),
  }))

  return (
    <ErrorBoundary name="StudioLayout">
      <CommandPaletteProvider>
        <SidebarProvider
          style={
            {
              "--sidebar-width": "15rem",
              "--header-height": "2.5rem",
            } as React.CSSProperties
          }
        >
          <StudioSidebar />
          <SidebarInset>
            <StudioHeader projects={projects} />
            <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-5 lg:p-5">
              <ErrorBoundary name="StudioContent">{children}</ErrorBoundary>
            </div>
          </SidebarInset>
        </SidebarProvider>
      </CommandPaletteProvider>
    </ErrorBoundary>
  )
}
