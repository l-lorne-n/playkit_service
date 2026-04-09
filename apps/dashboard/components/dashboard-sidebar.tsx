"use client"

import * as React from "react"
import { useState, useCallback, useEffect } from "react"
import { useTranslations } from "next-intl"
import { useAuth } from "@clerk/nextjs"
import { motion, AnimatePresence } from "framer-motion"
import {
  Sidebar,
  SidebarContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  SidebarSeparator,
} from "@playkit/ui/sidebar"
import { cn } from "@/lib/utils"
import {
  FileCode,
  Wallet,
  Activity,
  Key as KeyIcon,
  Settings as SettingsIcon,
  Table as TableIcon,
  Sparkles,
  MessageSquare,
  ImageIcon,
  Mic,
  Cuboid,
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
  type LucideIcon,
} from "lucide-react"

// ============================================================
// Types
// ============================================================

export type SidebarLevel = "top" | "payment" | "settings" | "ai" | "microbackend"

interface NavItem {
  id: string
  title: string
  icon: LucideIcon
  disabled?: boolean
  hasSubLevel?: SidebarLevel
}

interface DashboardSidebarProps {
  selectedGameId: string | null
  activeView?: string
  onViewChange?: (view: string) => void
}

// ============================================================
// Slide animation variants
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
// View → SidebarLevel mapping
// ============================================================

const viewToSidebarLevel: Record<string, SidebarLevel> = {
  billing: "payment",
  "in-game-currency": "payment",
  "iap-products": "payment",
  bonus: "payment",
  "settings-info": "settings",
  settings: "settings",
  auth: "settings",
  "ai-text": "ai",
  "ai-image": "ai",
  "ai-voice": "ai",
  "ai-3d": "ai",
  workflows: "microbackend",
  "storage-browser": "microbackend",
  "mb-usage": "microbackend",
}

// ============================================================
// Component
// ============================================================

export function DashboardSidebar({
  selectedGameId,
  activeView = "overview",
  onViewChange,
}: DashboardSidebarProps) {
  const t = useTranslations("dashboard.sidebar")
  const { orgId } = useAuth()

  const isOrganization = !!orgId
  const [sidebarLevel, setSidebarLevel] = useState<SidebarLevel>("top")
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1)

  // Sync sidebar level with active view
  useEffect(() => {
    const level = viewToSidebarLevel[activeView]
    if (level && level !== sidebarLevel) {
      setSlideDirection(1)
      setSidebarLevel(level)
    }
  }, [activeView]) // eslint-disable-line react-hooks/exhaustive-deps

  const enterSubLevel = useCallback((level: SidebarLevel) => {
    setSlideDirection(1)
    setSidebarLevel(level)
  }, [])

  const goBack = useCallback(() => {
    setSlideDirection(-1)
    setSidebarLevel("top")
  }, [])

  // ---- Navigation definitions ----

  // Title-scoped (upper zone)
  const titleScopedNav: NavItem[] = [
    { id: "overview", title: t("overview"), icon: Activity },
    { id: "data", title: t("data"), icon: TableIcon },
    { id: "logs", title: t("logs"), icon: ScrollText },
    { id: "ai", title: t("aiNative"), icon: Sparkles, hasSubLevel: "ai" },
    { id: "payment", title: t("payment"), icon: CreditCard, hasSubLevel: "payment" },
    ...(process.env.NEXT_PUBLIC_SHOW_MICROBACKEND_UI !== "false"
      ? [{ id: "microbackend", title: t("microbackend"), icon: Workflow, hasSubLevel: "microbackend" as SidebarLevel }]
      : []),
    { id: "contentSafety", title: t("contentSafety"), icon: ShieldCheck },
    { id: "settings", title: t("settings"), icon: SettingsIcon, hasSubLevel: "settings" },
  ]

  // Account-level (lower zone)
  const accountNav: NavItem[] = [
    { id: "tokens", title: t("developerKeys"), icon: KeyIcon },
    { id: "sdk", title: t("sdk"), icon: FileCode },
    { id: "wallet", title: isOrganization ? t("orgWallet") : t("wallet"), icon: Wallet },
  ]

  // Sub-level definitions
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
    { id: "ai-text", title: t("textSynthesis"), icon: MessageSquare },
    { id: "ai-image", title: t("imageSynthesis"), icon: ImageIcon },
    { id: "ai-voice", title: t("voice"), icon: Mic },
    { id: "ai-3d", title: t("threeDSynthesis"), icon: Cuboid },
  ]

  const microbackendSubNav: NavItem[] = [
    { id: "workflows", title: t("workflows"), icon: Workflow },
    { id: "storage-browser", title: t("storageBrowser"), icon: TableIcon },
    { id: "mb-usage", title: t("mbUsage"), icon: Activity },
  ]

  // ---- Render helpers ----

  const handleNavClick = useCallback((item: NavItem) => {
    if (item.disabled) return
    if (item.hasSubLevel) {
      enterSubLevel(item.hasSubLevel)
      // Navigate to first sub-item
      const subItems: Record<SidebarLevel, string> = {
        payment: "billing",
        settings: "settings",
        ai: "ai-text",
        microbackend: "workflows",
        top: "overview",
      }
      onViewChange?.(subItems[item.hasSubLevel])
    } else {
      onViewChange?.(item.id)
    }
  }, [enterSubLevel, onViewChange])

  const isActive = useCallback((id: string) => activeView === id, [activeView])

  const renderNavItem = useCallback((item: NavItem) => (
    <SidebarMenuItem key={item.id}>
      <SidebarMenuButton
        onClick={() => handleNavClick(item)}
        isActive={!item.hasSubLevel && isActive(item.id)}
        tooltip={item.title}
        className={cn(
          "relative",
          item.disabled && "opacity-50 cursor-not-allowed"
        )}
      >
        {!item.hasSubLevel && isActive(item.id) && (
          <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 bg-primary" />
        )}
        <item.icon className={cn(
          "size-4 transition-colors duration-200",
          !item.hasSubLevel && isActive(item.id) ? "text-primary" : "text-muted-foreground"
        )} />
        <span className="flex-1">{item.title}</span>
        {item.hasSubLevel && (
          <ChevronRight className="size-4 text-muted-foreground" />
        )}
      </SidebarMenuButton>
    </SidebarMenuItem>
  ), [handleNavClick, isActive])

  const renderSubNav = useCallback((
    parentTitle: string,
    items: NavItem[],
    extraItems?: React.ReactNode
  ) => (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          {/* Back button */}
          <SidebarMenuItem>
            <SidebarMenuButton onClick={goBack} className="mb-1">
              <ChevronLeft className="size-4" />
              <span className="font-medium">{parentTitle}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>

          {/* Sub items */}
          {items.map(item => (
            <SidebarMenuItem key={item.id}>
              <SidebarMenuButton
                onClick={() => !item.disabled && onViewChange?.(item.id)}
                isActive={isActive(item.id)}
                tooltip={item.title}
                className={cn(
                  "relative",
                  item.disabled && "opacity-50 cursor-not-allowed"
                )}
              >
                {isActive(item.id) && (
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 bg-primary" />
                )}
                <item.icon className={cn(
                  "size-4 transition-colors duration-200",
                  isActive(item.id) ? "text-primary" : "text-muted-foreground"
                )} />
                <span>{item.title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}

          {extraItems}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  ), [goBack, isActive, onViewChange])

  // ---- Render ----

  return (
    <Sidebar collapsible="none" className="bg-transparent h-full overflow-hidden">
      <SidebarContent className="overflow-hidden">
        <AnimatePresence mode="wait" custom={slideDirection}>
          <motion.div
            key={sidebarLevel}
            custom={slideDirection}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="h-full"
          >
            {sidebarLevel === "top" && (
              <>
                {/* Title-scoped zone */}
                <SidebarGroup>
                  <SidebarGroupLabel>{t("titleScoped") || "Title"}</SidebarGroupLabel>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      {titleScopedNav.map(renderNavItem)}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </SidebarGroup>

                <SidebarSeparator />

                {/* Account-level zone */}
                <SidebarGroup>
                  <SidebarGroupLabel>{t("accountLevel") || "Account"}</SidebarGroupLabel>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      {accountNav.map(renderNavItem)}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </SidebarGroup>
              </>
            )}

            {sidebarLevel === "payment" && renderSubNav(t("payment"), paymentSubNav)}

            {sidebarLevel === "settings" && renderSubNav(t("settings"), settingsSubNav)}

            {sidebarLevel === "microbackend" && renderSubNav(t("microbackend"), microbackendSubNav)}

            {sidebarLevel === "ai" && renderSubNav(
              t("aiNative"),
              aiSubNav,
              <SidebarMenuItem>
                <SidebarMenuButton asChild className="text-muted-foreground">
                  <a
                    href="https://docs.playkit.ai"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <BookOpen className="size-4" />
                    <span>{t("documentation") || "Documentation"}</span>
                  </a>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )}
          </motion.div>
        </AnimatePresence>
      </SidebarContent>
    </Sidebar>
  )
}
