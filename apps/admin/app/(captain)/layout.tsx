import { notFound } from "next/navigation"
import { requirePlatformRole } from "@playkit/auth/server"
import { ErrorBoundary, SidebarInset, SidebarProvider } from "@playkit/ui"
import { CaptainHeader } from "@/components/captain/captain-header"
import { CaptainSidebar } from "@/components/captain/captain-sidebar"

export const dynamic = "force-dynamic"

export default async function CaptainLayout({
  children,
}: {
  children: React.ReactNode
}) {
  let userRole
  try {
    const session = await requirePlatformRole([
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    userRole = session.userRole
  } catch {
    notFound()
  }

  return (
    <ErrorBoundary name="CaptainLayout">
      <SidebarProvider
        style={
          {
            "--sidebar-width": "18rem",
            "--header-height": "3.5rem",
          } as React.CSSProperties
        }
      >
        <CaptainSidebar userRole={userRole} />
        <SidebarInset>
          <CaptainHeader />
          <div className="flex flex-1 flex-col">
            <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
              <ErrorBoundary name="CaptainContent">{children}</ErrorBoundary>
            </div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </ErrorBoundary>
  )
}
