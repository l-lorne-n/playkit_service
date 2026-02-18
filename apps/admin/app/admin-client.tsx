"use client"

import { useState, lazy, Suspense } from "react"
import { SidebarProvider, SidebarInset } from "@playkit/ui"
import { AdminSidebar } from "@/components/admin-sidebar"
import { AdminHeader } from "@/components/admin-header"
import { AdminStatsOverview } from "@/components/admin-stats-overview"
import { ErrorBoundary } from "@playkit/ui"
import type { UserRole } from "@playkit/auth/client"

// 懒加载 admin 组件以优化性能
const GamesList = lazy(() => import("@/components/admin/games-list").then(m => ({ default: m.GamesList })))
const LogsViewer = lazy(() => import("@/components/admin/logs-viewer").then(m => ({ default: m.LogsViewer })))
const ActivityOperations = lazy(() => import("@/components/admin/activity-operations").then(m => ({ default: m.ActivityOperations })))
const PlatformModelsManagement = lazy(() => import("@/components/admin/platform-models-management").then(m => ({ default: m.PlatformModelsManagement })))
const KeyVaultManagement = lazy(() => import("@/components/admin/key-vault-management").then(m => ({ default: m.KeyVaultManagement })))
const UserManagement = lazy(() => import("@/components/admin/user-management").then(m => ({ default: m.UserManagement })))
const InvitationManagement = lazy(() => import("@/components/admin/invitation-management").then(m => ({ default: m.InvitationManagement })))
const TicketManagement = lazy(() => import("@/components/admin/ticket-management").then(m => ({ default: m.TicketManagement })))
const ModelReroutesManagement = lazy(() => import("@/components/admin/model-reroutes-management").then(m => ({ default: m.ModelReroutesManagement })))
const DefaultModelsManagement = lazy(() => import("@/components/admin/default-models-management").then(m => ({ default: m.DefaultModelsManagement })))
const NotificationsManagement = lazy(() => import("@/components/admin/notifications-management").then(m => ({ default: m.NotificationsManagement })))
const SDKVersionsManagement = lazy(() => import("@/components/admin/sdk-versions-management").then(m => ({ default: m.SDKVersionsManagement })))
const FailoverConfigSection = lazy(() => import("@/components/admin/failover-config-section").then(m => ({ default: m.FailoverConfigSection })))
const OrganizationsManagement = lazy(() => import("@/components/admin/organizations-management").then(m => ({ default: m.OrganizationsManagement })))
const RegisteredClientsManagement = lazy(() => import("@/components/admin/registered-clients-management").then(m => ({ default: m.RegisteredClientsManagement })))

// Loading spinner component
function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center p-8">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
    </div>
  )
}

interface AdminNewClientProps {
  userRole: UserRole
}

export function AdminNewClient({ userRole }: AdminNewClientProps) {
  const [activeView, setActiveView] = useState<string>("overview")
  // 用于从用户管理导航到组织详情
  const [pendingOrgId, setPendingOrgId] = useState<string | null>(null)

  // 处理从用户管理模块跳转到组织
  const handleNavigateToOrganization = (orgId: string) => {
    setPendingOrgId(orgId)
    setActiveView('organizations')
  }

  // 清除待打开的组织ID
  const clearPendingOrgId = () => {
    setPendingOrgId(null)
  }

  // 渲染内容区域
  const renderContent = () => {
    switch (activeView) {
      case 'overview':
        return <AdminStatsOverview userRole={userRole} />

      case 'games':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <GamesList userRole={userRole} />
          </Suspense>
        )

      case 'logs':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <LogsViewer />
          </Suspense>
        )

      case 'activity':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <ActivityOperations />
          </Suspense>
        )

      case 'models':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <PlatformModelsManagement />
          </Suspense>
        )

      case 'keys':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <KeyVaultManagement />
          </Suspense>
        )

      case 'users':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <UserManagement
              userRole={userRole}
              onNavigateToOrganization={handleNavigateToOrganization}
            />
          </Suspense>
        )

      case 'invitations':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <InvitationManagement userRole={userRole} />
          </Suspense>
        )

      case 'tickets':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <TicketManagement />
          </Suspense>
        )

      case 'reroutes':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <ModelReroutesManagement />
          </Suspense>
        )

      case 'failover':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <FailoverConfigSection />
          </Suspense>
        )

      case 'default-models':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <DefaultModelsManagement />
          </Suspense>
        )

      case 'notifications':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <NotificationsManagement />
          </Suspense>
        )

      case 'sdk-versions':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <SDKVersionsManagement />
          </Suspense>
        )

      case 'organizations':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <OrganizationsManagement
              initialOrgId={pendingOrgId}
              onInitialOrgHandled={clearPendingOrgId}
            />
          </Suspense>
        )

      case 'registered-clients':
        return (
          <Suspense fallback={<LoadingSpinner />}>
            <RegisteredClientsManagement />
          </Suspense>
        )

      default:
        return (
          <div className="flex items-center justify-center p-8">
            <p className="text-gray-600">Click one of the tab on the left 选择一个左侧的Tab</p>
          </div>
        )
    }
  }

  return (
    <ErrorBoundary name="AdminNewClient">
      <SidebarProvider
        style={
          {
            "--sidebar-width": "18rem",
            "--header-height": "3.5rem",
          } as React.CSSProperties
        }
      >
        <AdminSidebar
          activeView={activeView}
          onViewChange={setActiveView}
          userRole={userRole}
        />

        <SidebarInset>
          <AdminHeader />

          <div className="flex flex-1 flex-col">
            <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
              {/* Main Content */}
              <ErrorBoundary name="Admin-Content">
                {renderContent()}
              </ErrorBoundary>
            </div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </ErrorBoundary>
  )
}
