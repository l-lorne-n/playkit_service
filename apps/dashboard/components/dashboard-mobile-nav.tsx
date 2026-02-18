"use client"

import { useState, useCallback, useEffect } from "react"
import { useTranslations } from "next-intl"
import { useAuth } from "@clerk/nextjs"
import { OrganizationSwitcher } from "@clerk/nextjs"
import { motion, AnimatePresence } from "framer-motion"
import { cn } from "@/lib/utils"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  FileCode,
  Wallet,
  HelpCircle,
  Activity,
  Key as KeyIcon,
  Settings as SettingsIcon,
  Table as TableIcon,
  Sparkles,
  Store,
  FlaskConical,
  CreditCard,
  ShieldCheck,
  ScrollText,
  Coins,
  ShoppingCart,
  Gift,
  Info,
  Lock,
  ChevronRight,
  ChevronLeft,
  BookOpen,
  Workflow,
  Search,
  Menu,
  X,
  Gamepad2,
  ChevronsUpDown,
  Check,
  Plus,
  type LucideIcon,
} from "lucide-react"
import { CreateGameDialog } from "@/components/create-game-dialog"

// ============================================================
// Types (matching dashboard-new-client.tsx)
// ============================================================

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

type NavLevel = "top" | "payment" | "settings" | "ai" | "microbackend"

interface NavItem {
  id: string
  title: string
  icon: LucideIcon
  disabled?: boolean
  hasSubLevel?: NavLevel
}

interface DashboardMobileNavProps {
  titles: Title[]
  selectedTitle?: Title
  selectedGame?: Game
  activeView: string
  onViewChange: (view: string) => void
  onSelectTitle: (titleId: string) => void
  onDeselectTitle: () => void
  onSelectGame: (gameId: string) => void
}

// ============================================================
// View → NavLevel mapping (same as sidebar)
// ============================================================

const viewToNavLevel: Record<string, NavLevel> = {
  billing: "payment",
  "in-game-currency": "payment",
  "iap-products": "payment",
  bonus: "payment",
  "settings-info": "settings",
  settings: "settings",
  auth: "settings",
  models: "ai",
  playground: "ai",
  workflows: "microbackend",
  "storage-browser": "microbackend",
  "mb-usage": "microbackend",
}

// ============================================================
// Animation variants
// ============================================================

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? "100%" : "-100%",
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction > 0 ? "-100%" : "100%",
    opacity: 0,
  }),
}

// ============================================================
// Component
// ============================================================

export function DashboardMobileNav({
  titles,
  selectedTitle,
  selectedGame,
  activeView,
  onViewChange,
  onSelectTitle,
  onDeselectTitle,
  onSelectGame,
}: DashboardMobileNavProps) {
  const t = useTranslations("dashboard.sidebar")
  const tHeader = useTranslations("dashboard.header")
  const { orgId } = useAuth()

  const isOrganization = !!orgId
  const enableHelperCenter = process.env.NEXT_PUBLIC_ENABLE_HELPER_CENTER !== "false"
  const enableOrganization = process.env.NEXT_PUBLIC_ENABLE_CLERK_ORGANIZATION === "true"

  const [isOpen, setIsOpen] = useState(false)
  const [navLevel, setNavLevel] = useState<NavLevel>("top")
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1)

  // Sync nav level with active view
  useEffect(() => {
    const level = viewToNavLevel[activeView]
    if (level && level !== navLevel) {
      setSlideDirection(1)
      setNavLevel(level)
    }
  }, [activeView]) // eslint-disable-line react-hooks/exhaustive-deps

  // Reset nav level when overlay closes
  useEffect(() => {
    if (!isOpen) {
      // Small delay to let exit animation play
      const timer = setTimeout(() => {
        const level = viewToNavLevel[activeView]
        setNavLevel(level || "top")
      }, 250)
      return () => clearTimeout(timer)
    }
  }, [isOpen, activeView])

  // Lock body scroll when overlay is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden"
    } else {
      document.body.style.overflow = ""
    }
    return () => {
      document.body.style.overflow = ""
    }
  }, [isOpen])

  const toggleNav = useCallback(() => {
    setIsOpen(prev => !prev)
  }, [])

  const closeNav = useCallback(() => {
    setIsOpen(false)
  }, [])

  const enterSubLevel = useCallback((level: NavLevel) => {
    setSlideDirection(1)
    setNavLevel(level)
  }, [])

  const goBack = useCallback(() => {
    setSlideDirection(-1)
    setNavLevel("top")
  }, [])

  // ---- Navigation definitions (matching sidebar exactly) ----

  const titleScopedNav: NavItem[] = [
    { id: "overview", title: t("overview"), icon: Activity },
    { id: "data", title: t("data"), icon: TableIcon },
    { id: "logs", title: t("logs"), icon: ScrollText },
    { id: "ai", title: t("aiNative"), icon: Sparkles, hasSubLevel: "ai" },
    { id: "payment", title: t("payment"), icon: CreditCard, hasSubLevel: "payment" },
    { id: "microbackend", title: t("microbackend"), icon: Workflow, hasSubLevel: "microbackend" },
    { id: "contentSafety", title: t("contentSafety"), icon: ShieldCheck },
    { id: "settings", title: t("settings"), icon: SettingsIcon, hasSubLevel: "settings" },
  ]

  const accountNav: NavItem[] = [
    { id: "tokens", title: t("developerKeys"), icon: KeyIcon },
    { id: "sdk", title: t("sdk"), icon: FileCode },
    { id: "wallet", title: isOrganization ? t("orgWallet") : t("wallet"), icon: Wallet },
    ...(enableHelperCenter
      ? [{ id: "support", title: t("support"), icon: HelpCircle }]
      : []),
  ]

  const paymentSubNav: NavItem[] = [
    { id: "billing", title: t("billingMode"), icon: CreditCard },
    { id: "in-game-currency", title: t("inGameCurrency"), icon: Coins },
    { id: "iap-products", title: t("iapProducts"), icon: ShoppingCart },
    { id: "bonus", title: t("bonus"), icon: Gift },
  ]

  const settingsSubNav: NavItem[] = [
    { id: "settings", title: t("infoSettings"), icon: Info },
    { id: "auth", title: t("login"), icon: Lock },
  ]

  const aiSubNav: NavItem[] = [
    { id: "models", title: t("models"), icon: Store },
    { id: "playground", title: t("playground") || "Playground", icon: FlaskConical },
  ]

  const microbackendSubNav: NavItem[] = [
    { id: "workflows", title: t("workflows"), icon: Workflow },
    { id: "storage-browser", title: t("storageBrowser"), icon: TableIcon },
    { id: "mb-usage", title: t("mbUsage"), icon: Activity },
  ]

  // ---- Handlers ----

  const handleNavClick = useCallback((item: NavItem) => {
    if (item.disabled) return
    if (item.hasSubLevel) {
      enterSubLevel(item.hasSubLevel)
      const subItems: Record<NavLevel, string> = {
        payment: "billing",
        settings: "settings",
        ai: "models",
        microbackend: "workflows",
        top: "overview",
      }
      onViewChange(subItems[item.hasSubLevel])
    } else {
      onViewChange(item.id)
      closeNav()
    }
  }, [enterSubLevel, onViewChange, closeNav])

  const handleSubNavClick = useCallback((id: string) => {
    onViewChange(id)
    closeNav()
  }, [onViewChange, closeNav])

  const isActive = useCallback((id: string) => activeView === id, [activeView])

  // ---- Render helpers ----

  const renderNavItem = (item: NavItem) => (
    <button
      key={item.id}
      onClick={() => handleNavClick(item)}
      className={cn(
        "relative flex items-center gap-3 w-full px-4 py-3 text-sm transition-colors",
        "active:bg-accent/50",
        item.disabled && "opacity-50 cursor-not-allowed",
        !item.hasSubLevel && isActive(item.id)
          ? "text-foreground"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      {/* Active indicator */}
      {!item.hasSubLevel && isActive(item.id) && (
        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-primary rounded-r" />
      )}
      <item.icon className={cn(
        "size-[18px] shrink-0 transition-colors duration-200",
        !item.hasSubLevel && isActive(item.id) ? "text-primary" : "text-muted-foreground"
      )} />
      <span className="flex-1 text-left">{item.title}</span>
      {item.hasSubLevel && (
        <ChevronRight className="size-4 text-muted-foreground/60" />
      )}
    </button>
  )

  const renderSubLevel = (
    parentTitle: string,
    items: NavItem[],
    extraItems?: React.ReactNode
  ) => (
    <div>
      {/* Back button */}
      <button
        onClick={goBack}
        className="flex items-center gap-2 w-full px-4 py-3 text-sm font-medium text-foreground active:bg-accent/50"
      >
        <ChevronLeft className="size-4" />
        <span>{parentTitle}</span>
      </button>

      {/* Sub items */}
      {items.map(item => (
        <button
          key={item.id}
          onClick={() => !item.disabled && handleSubNavClick(item.id)}
          className={cn(
            "relative flex items-center gap-3 w-full px-4 py-3 text-sm transition-colors",
            "active:bg-accent/50",
            item.disabled && "opacity-50 cursor-not-allowed",
            isActive(item.id)
              ? "text-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {isActive(item.id) && (
            <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-primary rounded-r" />
          )}
          <item.icon className={cn(
            "size-[18px] shrink-0 transition-colors duration-200",
            isActive(item.id) ? "text-primary" : "text-muted-foreground"
          )} />
          <span>{item.title}</span>
        </button>
      ))}

      {extraItems}
    </div>
  )

  // ---- Main render ----

  return (
    <div className="md:hidden">
      {/* ============================================================ */}
      {/* Navigation Overlay */}
      {/* ============================================================ */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop - 25% opacity overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 top-14 z-40 bg-black/25"
              onClick={closeNav}
            />

            {/* Navigation Panel - slides down from under the header */}
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
              className="fixed left-0 right-0 top-14 z-50 max-h-[85vh] overflow-y-auto overscroll-contain bg-background border-b shadow-2xl"
            >
              {/* Org + Title Switchers */}
              <div className="flex items-center gap-1 px-4 py-3 border-b">
                {enableOrganization && (
                  <>
                    <OrganizationSwitcher
                      hidePersonal={false}
                      appearance={{
                        elements: {
                          rootBox: "flex items-center",
                          organizationSwitcherTrigger:
                            "flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-accent/50 text-sm font-medium transition-colors [&>span]:max-w-[100px] [&>span]:truncate",
                          organizationPreviewAvatarBox: "size-5",
                        }
                      }}
                    />
                    <span className="text-muted-foreground/40 mx-1 select-none">/</span>
                  </>
                )}

                {/* Title Switcher */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-accent/50 text-sm font-medium transition-colors outline-none">
                      <Gamepad2 className="size-4 text-muted-foreground" />
                      <span className="max-w-[140px] truncate">
                        {selectedTitle?.name || tHeader("allTitles")}
                      </span>
                      <ChevronsUpDown className="size-3.5 text-muted-foreground/60" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuItem
                      onClick={() => {
                        onDeselectTitle()
                        closeNav()
                      }}
                      className="flex items-center gap-2.5 py-2 cursor-pointer"
                    >
                      <Gamepad2 className="size-4 text-muted-foreground" />
                      <span className="flex-1 truncate">{tHeader("allTitles")}</span>
                      {!selectedTitle && <Check className="size-4 text-primary" />}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {titles.map((title) => (
                      <DropdownMenuItem
                        key={title.id}
                        onClick={() => {
                          onSelectTitle(title.id)
                        }}
                        className="flex items-center gap-2.5 py-2 cursor-pointer"
                      >
                        <Gamepad2 className="size-4 text-muted-foreground" />
                        <span className="flex-1 truncate">{title.name}</span>
                        {selectedTitle?.id === title.id && (
                          <Check className="size-4 text-primary" />
                        )}
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <CreateGameDialog>
                      <DropdownMenuItem
                        onSelect={(e) => e.preventDefault()}
                        className="flex items-center gap-2.5 py-2 cursor-pointer text-muted-foreground hover:text-foreground"
                      >
                        <Plus className="size-4" />
                        <span>{tHeader("createGame")}</span>
                      </DropdownMenuItem>
                    </CreateGameDialog>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* Navigation List */}
              <div className="overflow-hidden">
                <AnimatePresence mode="wait" custom={slideDirection}>
                  <motion.div
                    key={navLevel}
                    custom={slideDirection}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.2, ease: "easeInOut" }}
                  >
                    {navLevel === "top" && (
                      <>
                        {/* Title-scoped group */}
                        <div className="py-1">
                          <div className="px-4 py-2 text-xs font-medium text-muted-foreground/60 uppercase tracking-wider">
                            {t("titleScoped") || "Title"}
                          </div>
                          {titleScopedNav.map(renderNavItem)}
                        </div>

                        <div className="mx-4 border-t" />

                        {/* Account-level group */}
                        <div className="py-1">
                          <div className="px-4 py-2 text-xs font-medium text-muted-foreground/60 uppercase tracking-wider">
                            {t("accountLevel") || "Account"}
                          </div>
                          {accountNav.map(renderNavItem)}
                        </div>
                      </>
                    )}

                    {navLevel === "payment" && renderSubLevel(t("payment"), paymentSubNav)}

                    {navLevel === "settings" && renderSubLevel(t("settings"), settingsSubNav)}

                    {navLevel === "microbackend" && renderSubLevel(t("microbackend"), microbackendSubNav)}

                    {navLevel === "ai" && renderSubLevel(
                      t("aiNative"),
                      aiSubNav,
                      <a
                        href="https://docs.playkit.ai"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-3 w-full px-4 py-3 text-sm text-muted-foreground hover:text-foreground transition-colors active:bg-accent/50"
                      >
                        <BookOpen className="size-[18px] shrink-0" />
                        <span>{t("documentation") || "Documentation"}</span>
                      </a>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Bottom safe area padding */}
              <div className="h-2" />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ============================================================ */}
      {/* Bottom Floating Bar */}
      {/* ============================================================ */}
      <div
        className="fixed bottom-4 left-4 right-4 z-50"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <div className="flex items-center h-12 rounded-full bg-background/90 backdrop-blur-xl border border-border/50 shadow-lg px-4 gap-3">
          {/* Search placeholder */}
          <button
            className="flex items-center gap-2 flex-1 text-sm text-muted-foreground"
            onClick={() => {
              // TODO: wire up command palette / search
            }}
          >
            <Search className="size-4 shrink-0" />
            <span>{t("find") || "Find..."}</span>
          </button>

          {/* Menu toggle */}
          <button
            onClick={toggleNav}
            className="flex items-center justify-center size-8 rounded-full text-muted-foreground hover:text-foreground transition-colors active:bg-accent/50"
          >
            <AnimatePresence mode="wait">
              {isOpen ? (
                <motion.div
                  key="close"
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                >
                  <X className="size-5" />
                </motion.div>
              ) : (
                <motion.div
                  key="menu"
                  initial={{ rotate: 90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: -90, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                >
                  <Menu className="size-5" />
                </motion.div>
              )}
            </AnimatePresence>
          </button>
        </div>
      </div>
    </div>
  )
}
