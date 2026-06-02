import { redirect } from "next/navigation"
import { auth } from "@clerk/nextjs/server"
import type { UserRole } from "@playkit/auth/client"
import { ErrorBoundary, SidebarInset, SidebarProvider } from "@playkit/ui"
import { CaptainHeader } from "@/components/captain/captain-header"
import { CaptainSidebar } from "@/components/captain/captain-sidebar"

export const dynamic = "force-dynamic"

const ADMIN_ROLES: UserRole[] = [
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
]

export default async function CaptainLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // Mirror the dashboard gate: read the role straight off sessionClaims (no
  // throw / error.message string-matching), and don't dead-end wrong-role
  // visitors on a bare 404. Unauthenticated → central authenticator;
  // insufficient role → homepage hub, which routes them to the right app.
  const { userId, sessionClaims } = await auth()
  if (!userId) {
    redirect(
      process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL ??
        "https://authenticator.playkit.ai/sign-in",
    )
  }

  const userRole = sessionClaims?.metadata?.role
  if (!userRole || !ADMIN_ROLES.includes(userRole)) {
    redirect(process.env.NEXT_PUBLIC_APP_URL ?? "https://playkit.ai")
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
