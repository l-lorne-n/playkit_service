import { notFound, redirect } from "next/navigation"
import { requireRole } from "@playkit/auth/server"
import { getTitlesWithGamesByOwner } from "@playkit/db"
import { ErrorBoundary, SidebarInset, SidebarProvider } from "@playkit/ui"
import { DashboardSidebar } from "@/components/dashboard-shell/dashboard-sidebar"
import { DashboardHeader } from "@/components/dashboard-shell/dashboard-header"
import { DashboardMobileNav } from "@/components/dashboard-shell/dashboard-mobile-nav"
import { getOwnerContext } from "@/utils/owner"
import { CommandPaletteProvider } from "@/components/dashboard-shell/command-palette"
import type { TitleOption } from "@/components/dashboard-shell/title-channel-switcher"

/**
 * 新版 PlayKit 外壳：任务驱动侧栏 + 紧凑面包屑顶栏 + Cmd+K。
 *
 * 这一层负责拉 Titles + Channels (games) 列表并传给 client-side
 * `<TitleChannelSwitcher>`。当前 scope 的实际解析交给 switcher：它读取
 * `?title=&channel=` 并在缺失时调用 `router.replace` 回写默认值，这样对任何
 * pathname（/ai、/configure/auth、/sdk、…）行为统一。
 *
 * 每个需要 channelId 的 page（如 /ai/page.tsx）自行读取 searchParams.channel。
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

  const { ownerId } = await getOwnerContext()

  const titles = await getTitlesWithGamesByOwner(ownerId).catch(() => [])

  const titleOptions: TitleOption[] = titles.map((t) => ({
    id: t.id,
    name: t.name,
    channels: (t.games ?? []).map((g) => ({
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
              "--header-height": "3rem",
            } as React.CSSProperties
          }
        >
          <DashboardSidebar />
          <SidebarInset>
            <DashboardHeader titles={titleOptions} />
            <div className="flex flex-1 flex-col gap-4 p-4 pb-20 lg:gap-5 lg:p-5 lg:pb-5">
              <ErrorBoundary name="StudioContent">{children}</ErrorBoundary>
            </div>
            <DashboardMobileNav titles={titleOptions} />
          </SidebarInset>
        </SidebarProvider>
      </CommandPaletteProvider>
    </ErrorBoundary>
  )
}
