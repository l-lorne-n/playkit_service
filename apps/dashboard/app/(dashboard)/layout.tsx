import { cookies } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { requirePlatformRole } from "@playkit/auth/server"
import { getTitlesWithAccessibleGames } from "@playkit/db"
import { ErrorBoundary, SidebarInset, SidebarProvider } from "@playkit/ui"
import { DashboardSidebar } from "@/components/dashboard-shell/dashboard-sidebar"
import { DashboardHeader } from "@/components/dashboard-shell/dashboard-header"
import { DashboardMobileNav } from "@/components/dashboard-shell/dashboard-mobile-nav"
import { ViewAllBanner } from "@/components/dashboard-shell/view-all-banner"
import { getOwnerContext } from "@/utils/owner"
import { CommandPaletteProvider } from "@/components/dashboard-shell/command-palette"
import { PaletteGlobalActions } from "@/components/dashboard-shell/palette-global-actions"
import type { TitleOption } from "@/components/dashboard-shell/title-channel-switcher"

const VIEW_MODE_COOKIE = "gameSwitcherViewMode"

/**
 * Dashboard shell. Resolves which titles + channels the user can see based on:
 *   1. `getOwnerContext()` → ownerId (org or personal) + orgRole
 *   2. `getTitlesWithAccessibleGames(ownerId, userId, viewMode)` filtered by
 *      explicit game_members rows (default 'my' mode for everyone, including
 *      admins — see plan PR3.B2 decision).
 *
 * Admin override: org:admin can flip `gameSwitcherViewMode` cookie to 'all' to
 * see every game in the org regardless of membership. UI shows a warning
 * banner while in this mode.
 */
export default async function StudioLayout({
  children,
}: {
  children: React.ReactNode
}) {
  let userId: string
  try {
    const auth = await requirePlatformRole([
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
        // Belt-and-suspenders: middleware normally intercepts unauthenticated
        // requests first. Send to the central authenticator (same target the
        // middleware uses), not the local /sign-in.
        redirect(
          process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL ??
            "https://authenticator.playkit.ai/sign-in",
        )
      }
      if (error.message === "Insufficient permissions") {
        notFound()
      }
    }
    throw error
  }

  const ctx = await getOwnerContext()
  const isAdmin = ctx.orgRole === "org:admin" || ctx.orgRole === null
  const requestedMode = (await cookies()).get(VIEW_MODE_COOKIE)?.value
  const viewMode: "my" | "all" =
    isAdmin && requestedMode === "all" ? "all" : "my"

  const titles = await getTitlesWithAccessibleGames(
    ctx.ownerId,
    userId,
    viewMode,
  ).catch(() => [])

  const titleOptions: TitleOption[] = titles.map((t) => ({
    id: t.id,
    name: t.name,
    channels: (t.games ?? []).map((g) => ({
      id: g.id,
      name: g.name,
      channelType: (g as { channel_type?: string | null }).channel_type ?? null,
    })),
  }))

  const accessibleGameCount = titleOptions.reduce(
    (acc, t) => acc + t.channels.length,
    0,
  )

  return (
    <ErrorBoundary name="StudioLayout">
      <CommandPaletteProvider>
        <PaletteGlobalActions />
        <SidebarProvider
          style={
            {
              "--sidebar-width": "15rem",
              "--header-height": "3rem",
            } as React.CSSProperties
          }
        >
          {/*
            Mobile uses the bottom pill-bar (DashboardMobileNav) for nav.
            shadcn's Sidebar with `collapsible="none"` short-circuits before
            its mobile-Sheet branch, so it would otherwise render as a real
            240px-wide aside on mobile too. Wrap with `hidden md:block` —
            matches Portal's pattern in
            developer_services/app/dashboard/dashboard-new-client.tsx:388.
          */}
          {/*
            `sticky top-0 h-svh self-start` pins the sidebar to the viewport so
            its footer (the account avatar/name) stays put while the page body
            scrolls — same mechanism the header uses. Without it the sidebar
            column stretches to the full page height and the footer scrolls away.
            `self-start` stops the flex row from stretching the column past h-svh;
            the inner SidebarContent then scrolls on its own when nav is long.
          */}
          <div className="sticky top-0 hidden h-svh self-start md:block">
            <DashboardSidebar titles={titleOptions} />
          </div>
          <SidebarInset>
            <DashboardHeader
              titles={titleOptions}
              orgRole={ctx.orgRole}
              viewMode={viewMode}
            />
            {viewMode === "all" && isAdmin ? (
              <ViewAllBanner gameCount={accessibleGameCount} />
            ) : null}
            {/*
              `overflow-x-hidden` is defense-in-depth: even after PR15-17
              chase down individual overflow sources, any untreated
              wide-content (long unbreakable string, recharts cell, etc.)
              would still push the viewport. Clipping at this wrapper
              contains the bleed instead of letting body width exceed the
              device viewport. Vertical scroll is unaffected.
            */}
            <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-x-hidden p-4 pb-20 lg:gap-5 lg:p-5 lg:pb-5">
              <ErrorBoundary name="StudioContent">{children}</ErrorBoundary>
            </div>
          </SidebarInset>
          <DashboardMobileNav titles={titleOptions} />
        </SidebarProvider>
      </CommandPaletteProvider>
    </ErrorBoundary>
  )
}
