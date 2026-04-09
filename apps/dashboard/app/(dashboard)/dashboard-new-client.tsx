"use client"

import { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import { SidebarProvider } from "@playkit/ui"
import { DashboardSidebar } from "@/components/dashboard-sidebar"
import { DashboardHeader } from "@/components/dashboard-header"
import { GameOverview } from "@/components/game-overview"
import { GameTokensSection } from "@/components/game-tokens-section"
import { GameLogsSection } from "@/components/game-logs-section"
import { GameDataSection } from "@/components/game-data-section"
import { GameSettingsSection } from "@/components/game-settings-section"
import { GameAuthSection } from "@/components/game-auth-section"
import { GameContentSafetySection } from "@/components/game-content-safety-section"
import { GameBillingSection } from "@/components/game-billing-section"
import { GameCurrencySection } from "@/components/game-currency-section"
import { GameBonusSection } from "@/components/game-bonus-section"
import { GameIapSection } from "@/components/game-iap-section"
import { SDKSection } from "@/components/sdk-section"
import { WalletSection } from "@/components/wallet-section"
import { WelcomeBanner } from "@/components/welcome-banner"
import { DeveloperGiftsBanner } from "@/components/developer-gifts-banner"
import { AICapabilitySection } from "@/components/ai-capability-section"
import { WorkflowListSection } from "@/components/workflow-list-section"
import { StorageBrowserSection } from "@/components/storage-browser-section"
import { MicrobackendUsageSection } from "@/components/microbackend-usage-section"
import { ChooseTitlePrompt } from "@/components/choose-title-prompt"
import { ErrorBoundary } from "@playkit/ui"
import { GameNotificationsAlert } from "@/components/game-notifications-alert"
import { CreateGameDialog } from "@/components/create-game-dialog"
import { Button } from "@playkit/ui"
import { useLocale, useTranslations } from "next-intl"
import {
  MessageCircle, X, Plus, PanelLeft,
  Activity, TableIcon, ScrollText, CreditCard,
  ShieldCheck, Settings as SettingsIcon, Info, Lock,
  Sparkles, MessageSquare, ImageIcon as ImageIconLucide, Mic, Cuboid, Workflow,
  type LucideIcon,
} from "lucide-react"

// All possible channel types (for display purposes)
type AllDistributionChannel = 'standalone' | 'steam_release' | 'steam_demo' | 'steam_playtest' | 'ios' | 'android' | 'xbox' | 'playstation' | 'nintendo' | 'epic'

interface Game {
  id: string
  name: string
  description?: string | null
  is_suspended: boolean
  is_hosted: boolean
  discount_rate?: number
  billing_to?: 'player' | 'developer'
  billing_mode?: 'on_demand' | 'iap' | 'free'
  block_player_ai_access?: boolean
  created_at: string
  updated_at: string
  title_id?: string | null
  channel_type?: AllDistributionChannel
  parent_channel?: AllDistributionChannel | null
}

interface Title {
  id: string
  name: string
  description?: string | null
  icon?: string | null
  icon_url?: string | null
  games: Game[]
}

interface DashboardNewClientProps {
  titles: Title[]
  showWelcome?: boolean
  initialTitleId?: string
  initialGameId?: string
}

// URL mapping: friendly URL params -> internal view names
const urlToViewMap: Record<string, string> = {
  'keys': 'tokens',
  'account': 'wallet',
  'models': 'ai-text',
  'playground': 'ai-text',
}

// Reverse mapping: internal view names -> URL params
const viewToUrlMap: Record<string, string> = {
  'tokens': 'keys',
}

// ============================================================
// View categorization
// ============================================================

// Views that require a title/game to be selected
const TITLE_SCOPED_VIEWS = new Set([
  'overview', 'data', 'logs',
  'ai-text', 'ai-image', 'ai-voice', 'ai-3d',
  'billing', 'in-game-currency', 'iap-products', 'bonus',
  'contentSafety',
  'settings', 'auth',
  'workflows', 'storage-browser', 'mb-usage',
])

// Views that don't require a title/game
const ACCOUNT_LEVEL_VIEWS = new Set([
  'tokens', 'sdk', 'wallet', 'support',
])

// Feature display names and icons for ChooseTitlePrompt
const FEATURE_ICONS: Record<string, LucideIcon> = {
  overview: Activity,
  data: TableIcon,
  logs: ScrollText,
  'ai-text': MessageSquare,
  'ai-image': ImageIconLucide,
  'ai-voice': Mic,
  'ai-3d': Cuboid,
  billing: CreditCard,
  'in-game-currency': CreditCard,
  'iap-products': CreditCard,
  bonus: CreditCard,
  contentSafety: ShieldCheck,
  settings: SettingsIcon,
  auth: Lock,
  workflows: Workflow,
  'storage-browser': TableIcon,
  'mb-usage': Activity,
}

export function DashboardNewClient({ titles, showWelcome, initialTitleId, initialGameId }: DashboardNewClientProps) {
  const searchParams = useSearchParams()
  const router = useRouter()
  const locale = useLocale()
  const t = useTranslations("dashboard.emptyState")
  const tSidebar = useTranslations("dashboard.sidebar")

  // Sidebar resize state
  const SIDEBAR_DEFAULT = 320
  const SIDEBAR_MIN = 200
  const SIDEBAR_COLLAPSE_THRESHOLD = 160
  const SIDEBAR_MAX = 480
  const [sidebarWidth, setSidebarWidth] = useState(SIDEBAR_DEFAULT)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const isResizing = useRef(false)

  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    isResizing.current = true
    const startX = e.clientX
    const startWidth = sidebarWidth

    const onMouseMove = (e: MouseEvent) => {
      const delta = e.clientX - startX
      const newWidth = startWidth + delta
      if (newWidth < SIDEBAR_COLLAPSE_THRESHOLD) {
        setSidebarCollapsed(true)
        setSidebarWidth(SIDEBAR_MIN)
      } else {
        setSidebarCollapsed(false)
        setSidebarWidth(Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, newWidth)))
      }
    }

    const onMouseUp = () => {
      isResizing.current = false
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }

    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseup', onMouseUp)
  }, [sidebarWidth])

  // State
  const [selectedTitleId, setSelectedTitleId] = useState<string | null>(initialTitleId ?? null)
  const [selectedGameId, setSelectedGameId] = useState<string | null>(initialGameId ?? null)
  const [activeView, setActiveView] = useState<string>('overview')
  const [showCommunityBanner, setShowCommunityBanner] = useState(() => {
    if (typeof window !== 'undefined') {
      const dismissedAt = localStorage.getItem('communityBannerDismissedAt')
      if (dismissedAt) {
        const dismissedTime = parseInt(dismissedAt, 10)
        const now = Date.now()
        const twentyFourHours = 24 * 60 * 60 * 1000
        if (now - dismissedTime < twentyFourHours) {
          return false
        }
      }
    }
    return true
  })

  const dismissCommunityBanner = () => {
    setShowCommunityBanner(false)
    localStorage.setItem('communityBannerDismissedAt', Date.now().toString())
  }

  // Derived state
  const selectedTitle = useMemo(() =>
    titles.find(t => t.id === selectedTitleId),
    [titles, selectedTitleId]
  )

  const selectedGame = useMemo(() => {
    if (!selectedTitle) return undefined
    return selectedTitle.games.find(g => g.id === selectedGameId)
  }, [selectedTitle, selectedGameId])

  const allGames = useMemo(() =>
    titles.flatMap(t => t.games),
    [titles]
  )

  // Handle view change from sidebar
  const handleViewChange = useCallback((viewId: string) => {
    setActiveView(viewId)

    // Update URL (always /?view=xxx)
    const urlParam = viewToUrlMap[viewId] || viewId
    window.history.replaceState(null, '', `/?view=${urlParam}`)
  }, [])

  // Initialize from URL on mount
  useEffect(() => {
    const viewFromUrl = searchParams.get('view')
    if (viewFromUrl) {
      const internalView = urlToViewMap[viewFromUrl] || viewFromUrl
      setActiveView(internalView)
    } else if (selectedGame) {
      // Default to overview if a game is selected
      setActiveView('overview')
    } else {
      // No game, no view param — default to overview (will show ChooseTitlePrompt)
      setActiveView('overview')
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Handle title selection (from header dropdown or ChooseTitlePrompt)
  const handleSelectTitle = useCallback((titleId: string) => {
    const title = titles.find(t => t.id === titleId)
    if (!title) return

    setSelectedTitleId(titleId)
    if (title.games.length > 0) {
      setSelectedGameId(title.games[0].id)
    } else {
      setSelectedGameId(null)
    }
  }, [titles])

  // Handle deselect title ("All Projects")
  const handleDeselectTitle = useCallback(() => {
    setSelectedTitleId(null)
    setSelectedGameId(null)
  }, [])

  // Handle game (channel) selection
  const handleSelectGame = useCallback((gameId: string) => {
    for (const title of titles) {
      const game = title.games.find(g => g.id === gameId)
      if (game) {
        setSelectedTitleId(title.id)
        setSelectedGameId(gameId)
        return
      }
    }
  }, [titles])

  // Handle new channel creation
  const handleChannelCreated = useCallback((newChannelId: string) => {
    if (selectedTitleId) {
      setSelectedGameId(newChannelId)
    }
    router.refresh()
  }, [selectedTitleId, router])

  // Get feature display name for ChooseTitlePrompt
  const getFeatureDisplayName = useCallback((viewId: string): string => {
    const nameMap: Record<string, string> = {
      overview: tSidebar("overview"),
      data: tSidebar("data"),
      logs: tSidebar("logs"),
      billing: tSidebar("billingMode"),
      'in-game-currency': tSidebar("inGameCurrency"),
      'iap-products': tSidebar("iapProducts"),
      bonus: tSidebar("bonus"),
      'ai-text': tSidebar("textSynthesis"),
      'ai-image': tSidebar("imageSynthesis"),
      'ai-voice': tSidebar("voice"),
      'ai-3d': tSidebar("threeDSynthesis"),
      contentSafety: tSidebar("contentSafety"),
      settings: tSidebar("settings"),
      auth: tSidebar("login"),
      workflows: tSidebar("workflows"),
      'storage-browser': tSidebar("storageBrowser"),
      'mb-usage': tSidebar("mbUsage"),
    }
    return nameMap[viewId] || viewId
  }, [tSidebar])

  // ============================================================
  // Content rendering
  // ============================================================

  const renderContent = () => {
    // Account-level views: render without title/game requirement
    if (ACCOUNT_LEVEL_VIEWS.has(activeView)) {
      return renderAccountView(activeView)
    }

    // Title-scoped views: need a selected game
    if (TITLE_SCOPED_VIEWS.has(activeView)) {
      if (!selectedGame) {
        // No game selected — show "Choose a title to continue"
        if (titles.length === 0) {
          return renderEmptyState()
        }
        return (
          <ChooseTitlePrompt
            featureName={getFeatureDisplayName(activeView)}
            featureIcon={FEATURE_ICONS[activeView] || Activity}
            titles={titles}
            onSelectTitle={handleSelectTitle}
          />
        )
      }
      return renderTitleScopedView(activeView)
    }

    // Fallback
    return renderEmptyState()
  }

  const renderAccountView = (viewId: string) => {
    switch (viewId) {
      case 'tokens':
        return <GameTokensSection games={allGames} />
      case 'sdk':
        return <SDKSection />
      case 'wallet':
        return <WalletSection />
      default:
        return null
    }
  }

  const renderTitleScopedView = (viewId: string) => {
    if (!selectedGame) return null

    switch (viewId) {
      case 'overview':
        return <GameOverview game={selectedGame} onViewChange={handleViewChange} />
      case 'data':
        return <GameDataSection gameId={selectedGame.id} />
      case 'logs':
        return <GameLogsSection gameId={selectedGame.id} />
      case 'billing':
        return <GameBillingSection game={selectedGame} />
      case 'in-game-currency':
        return <GameCurrencySection game={selectedGame} />
      case 'iap-products':
        return <GameIapSection game={selectedGame} />
      case 'bonus':
        return <GameBonusSection game={selectedGame} />
      case 'contentSafety':
        return <GameContentSafetySection game={selectedGame} />
      case 'settings':
        return <GameSettingsSection game={selectedGame} />
      case 'auth':
        return <GameAuthSection game={selectedGame} />
      case 'ai-text':
        return <AICapabilitySection capabilityType="text" selectedGameId={selectedGame.id} games={selectedTitle?.games || []} />
      case 'ai-image':
        return <AICapabilitySection capabilityType="image" selectedGameId={selectedGame.id} games={selectedTitle?.games || []} />
      case 'ai-voice':
        return <AICapabilitySection capabilityType="voice" selectedGameId={selectedGame.id} games={selectedTitle?.games || []} />
      case 'ai-3d':
        return <AICapabilitySection capabilityType="3d" selectedGameId={selectedGame.id} games={selectedTitle?.games || []} />
      case 'workflows':
        return <WorkflowListSection gameId={selectedGame.id} />
      case 'storage-browser':
        return <StorageBrowserSection gameId={selectedGame.id} />
      case 'mb-usage':
        return <MicrobackendUsageSection gameId={selectedGame.id} />
      default:
        return null
    }
  }

  const renderEmptyState = () => (
    <div className="flex flex-1 items-center justify-center min-h-[400px]">
      <div className="text-center space-y-4">
        <h2 className="text-2xl font-pixel">{t("title")}</h2>
        <p className="text-muted-foreground">
          {titles.length === 0 ? t("noGames") : t("selectGame")}
        </p>
        {titles.length === 0 && (
          <CreateGameDialog>
            <Button>
              <Plus className="size-4 mr-2" />
              {t("createGame")}
            </Button>
          </CreateGameDialog>
        )}
      </div>
    </div>
  )

  return (
    <ErrorBoundary name="DashboardNewClient">
      <SidebarProvider
        open={!sidebarCollapsed}
        onOpenChange={(open) => setSidebarCollapsed(!open)}
        style={
          {
            "--sidebar-width": `${sidebarWidth}px`,
          } as React.CSSProperties
        }
      >
        <div className="flex flex-col h-screen w-full overflow-hidden">
          {/* Header */}
          <DashboardHeader
            titles={titles}
            selectedTitle={selectedTitle}
            selectedGame={selectedGame}
            onSelectTitle={handleSelectTitle}
            onDeselectTitle={handleDeselectTitle}
            onSelectGame={handleSelectGame}
            onChannelCreated={handleChannelCreated}
          />

          {/* Sidebar + Content */}
          <div className="flex flex-1 w-full overflow-hidden">
            {sidebarCollapsed && (
              <button
                onClick={() => setSidebarCollapsed(false)}
                className="fixed left-2 top-14 z-30 flex h-8 w-8 items-center justify-center rounded-md border bg-background shadow-sm hover:bg-accent transition-colors"
                title="Open sidebar"
              >
                <PanelLeft className="size-4" />
              </button>
            )}
            <DashboardSidebar
              selectedGameId={selectedGameId}
              activeView={activeView}
              onViewChange={handleViewChange}
            />
            {/* Resize handle */}
            {!sidebarCollapsed && (
              <div
                onMouseDown={handleResizeStart}
                className="w-1 cursor-col-resize hover:bg-border active:bg-primary/30 transition-colors shrink-0 hidden md:block"
              />
            )}

            <main className="flex-1 overflow-y-auto scroll-smooth">

              <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6 w-full">
                {/* Welcome Banner - Show for new users (only in overview) */}
                {showWelcome && activeView === 'overview' && selectedGame && (
                  <ErrorBoundary name="Dashboard-WelcomeBanner">
                    <WelcomeBanner />
                  </ErrorBoundary>
                )}

                {/* Developer Gifts Banner (only in overview) */}
                {activeView === 'overview' && selectedGame && (
                  <ErrorBoundary name="Dashboard-GiftsBanner">
                    <DeveloperGiftsBanner />
                  </ErrorBoundary>
                )}

                {/* Main content */}
                <ErrorBoundary name={`View-${activeView}`}>
                  {renderContent()}
                </ErrorBoundary>
              </div>
            </main>
          </div>

          {/* Floating elements - bottom right */}
          <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-3 items-end max-w-xs">
            {/* Game Notifications */}
            {selectedGameId && (
              <GameNotificationsAlert gameId={selectedGameId} />
            )}

            {/* Community Banner */}
            {showCommunityBanner && (
              <div className="flex items-start gap-2 px-3 py-2 text-xs rounded-lg bg-gradient-to-r from-blue-500/10 to-purple-500/10 border border-blue-500/20 shadow-lg">
                <MessageCircle className="size-4 text-blue-500 flex-shrink-0 mt-0.5" />
                <div className="flex flex-col flex-1">
                  <span className="font-medium text-foreground">
                    {locale === 'zh-CN' ? '有问题？' : 'Need help?'}
                  </span>
                  <a
                    href={locale === 'zh-CN'
                      ? 'https://applink.feishu.cn/client/chat/chatter/add_by_link?link_token=22fm3bc1-8105-48c3-baaa-06a6e285fdf9'
                      : 'https://discord.gg/rdJFWguhQv'
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {locale === 'zh-CN' ? '加入讨论社区，获得帮助！' : 'Join our community for support!'}
                  </a>
                </div>
                <button
                  onClick={dismissCommunityBanner}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  <X className="size-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </SidebarProvider>
    </ErrorBoundary>
  )
}
