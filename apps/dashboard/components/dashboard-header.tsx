"use client"

import { useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { OrganizationSwitcher, useUser, useClerk, UserProfile } from "@clerk/nextjs"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { LanguageSwitcher } from "@/components/language-switcher"
import { CreateChannelDialog } from "@/components/create-channel-dialog"
import { CreateGameDialog } from "@/components/create-game-dialog"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { PreferencesDialog } from "@/components/preferences-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  AlertTriangleIcon,
  BookOpenIcon,
  ChevronsUpDown,
  Check,
  ChevronLeft,
  Circle,
  Gamepad2,
  MoreHorizontal,
  Plus,
  UserCircle,
  LogOut,
  SlidersHorizontal,
} from "lucide-react"
import type { DistributionChannel, AllDistributionChannel } from "@playkit/db"

// Channel color mapping (Tailwind color name) - includes all channels for display
const CHANNEL_COLORS: Record<AllDistributionChannel, string> = {
  standalone: 'orange',
  steam_release: 'blue',
  steam_demo: 'cyan',
  steam_playtest: 'purple',
  ios: 'gray',
  android: 'green',
  xbox: 'green',
  playstation: 'blue',
  nintendo: 'red',
  epic: 'slate',
}

// Helper to get dynamic color classes - supports all channel types
function getChannelColorClasses(channel: AllDistributionChannel) {
  const colorMap: Record<AllDistributionChannel, string> = {
    standalone: 'fill-orange-500 text-orange-500',
    steam_release: 'fill-blue-500 text-blue-500',
    steam_demo: 'fill-cyan-500 text-cyan-500',
    steam_playtest: 'fill-purple-500 text-purple-500',
    ios: 'fill-gray-500 text-gray-500',
    android: 'fill-green-500 text-green-500',
    xbox: 'fill-green-600 text-green-600',
    playstation: 'fill-blue-600 text-blue-600',
    nintendo: 'fill-red-500 text-red-500',
    epic: 'fill-slate-500 text-slate-500',
  }
  return colorMap[channel] || 'fill-orange-500 text-orange-500'
}

interface Game {
  id: string
  name: string
  description?: string | null
  is_suspended: boolean
  is_hosted: boolean
  channel_type?: AllDistributionChannel
  title_id?: string | null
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

interface DashboardHeaderProps {
  titles?: Title[]
  selectedTitle?: Title
  selectedGame?: Game
  onSelectTitle?: (titleId: string) => void
  onDeselectTitle?: () => void
  onSelectGame?: (gameId: string) => void
  onChannelCreated?: (newChannelId: string) => void
}

export function DashboardHeader({
  titles = [],
  selectedTitle,
  selectedGame,
  onSelectTitle,
  onDeselectTitle,
  onSelectGame,
  onChannelCreated
}: DashboardHeaderProps) {
  const t = useTranslations("dashboard.header")
  const tSidebar = useTranslations("dashboard.sidebar")
  const { user } = useUser()
  const { signOut } = useClerk()
  const [showUserProfile, setShowUserProfile] = useState(false)
  const [showPreferences, setShowPreferences] = useState(false)

  // Get existing channels for the CreateChannelDialog
  const existingChannelsForDialog = selectedTitle?.games.map(g => ({
    id: g.id,
    name: g.name,
    channel_type: g.channel_type || 'standalone' as AllDistributionChannel
  })) || []

  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center border-b bg-background">
      {/* ============================================================ */}
      {/* Mobile Header */}
      {/* ============================================================ */}
      <div className="flex md:hidden flex-1 items-center px-3">
        {/* Left: Back button + Org indicator */}
        <div className="flex items-center shrink-0">
          {selectedTitle && (
            <button
              onClick={() => onDeselectTitle?.()}
              aria-label={t("allTitles")}
              className="flex items-center justify-center size-8 rounded-md hover:bg-accent/50 text-muted-foreground transition-colors"
            >
              <ChevronLeft className="size-5" />
            </button>
          )}
          <OrganizationSwitcher
              hidePersonal={false}
              appearance={{
                elements: {
                  rootBox: "flex items-center",
                  organizationSwitcherTrigger:
                    "flex items-center gap-1 px-1 py-1 rounded-md text-sm [&>span]:hidden",
                  organizationPreviewAvatarBox: "size-5",
                }
              }}
            />
        </div>

        {/* Center: Title + Channel switchers */}
        <nav className="flex-1 flex items-center justify-center text-sm min-w-0">
          {/* Title Switcher */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-1 px-1.5 py-1 rounded-md hover:bg-accent/50 text-sm font-medium transition-colors outline-none min-w-0">
                <Gamepad2 className="size-4 text-muted-foreground shrink-0" />
                <span className="max-w-[80px] truncate">
                  {selectedTitle?.name || t("allTitles")}
                </span>
                <ChevronsUpDown className="size-3 text-muted-foreground/60 shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" className="w-56">
              <DropdownMenuItem
                onClick={() => onDeselectTitle?.()}
                className="flex items-center gap-2.5 py-2 cursor-pointer"
              >
                <Gamepad2 className="size-4 text-muted-foreground" />
                <span className="flex-1 truncate">{t("allTitles")}</span>
                {!selectedTitle && <Check className="size-4 text-primary" />}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {titles.map((title) => (
                <DropdownMenuItem
                  key={title.id}
                  onClick={() => onSelectTitle?.(title.id)}
                  className="flex items-center gap-2.5 py-2 cursor-pointer"
                >
                  <Gamepad2 className="size-4 text-muted-foreground" />
                  <span className="flex-1 truncate">{title.name}</span>
                  {selectedTitle?.id === title.id && <Check className="size-4 text-primary" />}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <CreateGameDialog>
                <DropdownMenuItem
                  onSelect={(e) => e.preventDefault()}
                  className="flex items-center gap-2.5 py-2 cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <Plus className="size-4" />
                  <span>{t("createGame")}</span>
                </DropdownMenuItem>
              </CreateGameDialog>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Channel Selector */}
          {selectedTitle && selectedTitle.games.length > 0 && (
            <>
              <span className="text-muted-foreground/40 mx-1 select-none">/</span>
              {(() => {
                const currentChannel = selectedGame?.channel_type || 'standalone'
                const colorClasses = getChannelColorClasses(currentChannel)
                return (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="flex items-center gap-1 px-1.5 py-1 rounded-md hover:bg-accent/50 text-sm font-medium transition-colors outline-none min-w-0">
                        <Circle className={`size-2 shrink-0 ${colorClasses}`} />
                        <span className="max-w-[80px] truncate">
                          {t(`channels.${currentChannel}`)}
                        </span>
                        {selectedGame?.is_hosted && (
                          <Badge className="h-[16px] px-1 text-[9px] font-medium bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-200 border-0">
                            Pro
                          </Badge>
                        )}
                        <ChevronsUpDown className="size-3 text-muted-foreground/60 shrink-0" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="center" className="w-64">
                      {selectedTitle.games.map((game) => {
                        const channelType = game.channel_type || 'standalone'
                        const channelColorClasses = getChannelColorClasses(channelType)
                        const isSelected = selectedGame?.id === game.id
                        return (
                          <DropdownMenuItem
                            key={game.id}
                            onClick={() => onSelectGame?.(game.id)}
                            className="flex items-center gap-2.5 py-2 cursor-pointer"
                          >
                            <Circle className={`size-2 ${channelColorClasses}`} />
                            <div className="flex-1 min-w-0">
                              <div className="font-medium truncate">{t(`channels.${channelType}`)}</div>
                              <div className="text-xs text-muted-foreground truncate">
                                {t(`channelDesc.${channelType}`)}
                              </div>
                            </div>
                            {game.is_hosted && (
                              <Badge className="h-[18px] px-1.5 text-[10px] font-medium bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-200 border-0 shrink-0">
                                Pro
                              </Badge>
                            )}
                            {isSelected && <Check className="size-4 text-primary shrink-0" />}
                          </DropdownMenuItem>
                        )
                      })}
                      <DropdownMenuSeparator />
                      <CreateChannelDialog
                        titleId={selectedTitle.id}
                        existingChannels={existingChannelsForDialog}
                        onSuccess={onChannelCreated}
                      >
                        <DropdownMenuItem
                          onSelect={(e) => e.preventDefault()}
                          className="flex items-center gap-2.5 py-2 cursor-pointer text-muted-foreground hover:text-foreground"
                        >
                          <Plus className="size-4" />
                          <span>{t("createChannel")}</span>
                        </DropdownMenuItem>
                      </CreateChannelDialog>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )
              })()}
            </>
          )}
        </nav>

        {/* Right: ··· More menu */}
        <div className="shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button aria-label="More options" className="flex items-center justify-center size-8 rounded-md hover:bg-accent/50 text-muted-foreground transition-colors outline-none">
                <MoreHorizontal className="size-5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {/* User info */}
              <div className="flex items-center gap-2 px-2 py-1.5">
                {user?.imageUrl ? (
                  <img src={user.imageUrl} alt={user.firstName || "User"} className="size-8 rounded-full" />
                ) : (
                  <div className="flex size-8 items-center justify-center rounded-full bg-muted">
                    <span className="text-sm font-medium">{user?.firstName?.charAt(0) || "U"}</span>
                  </div>
                )}
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-medium truncate">{user?.firstName || "User"}</span>
                  <span className="text-xs text-muted-foreground truncate">{user?.primaryEmailAddress?.emailAddress}</span>
                </div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setShowUserProfile(true)}>
                <UserCircle className="size-4 mr-2" />
                {tSidebar("profile")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setShowPreferences(true)}>
                <SlidersHorizontal className="size-4 mr-2" />
                {tSidebar("preferences")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="https://docs.playkit.ai" target="_blank" rel="noopener noreferrer">
                  <BookOpenIcon className="size-4 mr-2" />
                  {t("documentation")}
                </Link>
              </DropdownMenuItem>
              <LanguageSwitcher />
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => signOut()}>
                <LogOut className="size-4 mr-2" />
                {tSidebar("signOut")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* ============================================================ */}
      {/* Desktop Header (unchanged) */}
      {/* ============================================================ */}
      <div className="hidden md:flex flex-1 items-center px-4">
        {/* Breadcrumb-style navigation */}
        <nav className="flex items-center text-sm">
          {/* Organization Switcher */}
          <OrganizationSwitcher
            hidePersonal={false}
            appearance={{
              elements: {
                rootBox: "flex items-center",
                organizationSwitcherTrigger:
                  "flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-accent/50 text-sm font-medium transition-colors [&>span]:max-w-[140px] [&>span]:truncate",
                organizationPreviewAvatarBox: "size-5",
              }
            }}
          />
          <span className="text-muted-foreground/60 mx-2 select-none">/</span>

          {/* Title Switcher */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-accent/50 text-sm font-medium transition-colors outline-none">
                <Gamepad2 className="size-4 text-muted-foreground" />
                <span className="max-w-[120px] truncate">
                  {selectedTitle?.name || t("allTitles")}
                </span>
                <ChevronsUpDown className="size-3.5 text-muted-foreground/60" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              {/* All Projects option */}
              <DropdownMenuItem
                onClick={() => onDeselectTitle?.()}
                className="flex items-center gap-2.5 py-2 cursor-pointer"
              >
                <Gamepad2 className="size-4 text-muted-foreground" />
                <span className="flex-1 truncate">{t("allTitles")}</span>
                {!selectedTitle && (
                  <Check className="size-4 text-primary" />
                )}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {titles.map((title) => (
                <DropdownMenuItem
                  key={title.id}
                  onClick={() => onSelectTitle?.(title.id)}
                  className="flex items-center gap-2.5 py-2 cursor-pointer"
                >
                  <Gamepad2 className="size-4 text-muted-foreground" />
                  <span className="flex-1 truncate">{title.name}</span>
                  {selectedTitle?.id === title.id && (
                    <Check className="size-4 text-primary" />
                  )}
                </DropdownMenuItem>
              ))}
              {/* Create Game Button */}
              <DropdownMenuSeparator />
              <CreateGameDialog>
                <DropdownMenuItem
                  onSelect={(e) => e.preventDefault()}
                  className="flex items-center gap-2.5 py-2 cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <Plus className="size-4" />
                  <span>{t("createGame")}</span>
                </DropdownMenuItem>
              </CreateGameDialog>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Channel Selector - Only show when a title is selected and has games */}
          {selectedTitle && selectedTitle.games.length > 0 && (
            <>
              <span className="text-muted-foreground/60 mx-2 select-none">/</span>
              {(() => {
                const currentChannel = selectedGame?.channel_type || 'standalone'
                const colorClasses = getChannelColorClasses(currentChannel)

                return (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-accent/50 text-sm font-medium transition-colors outline-none">
                        <Circle className={`size-2 ${colorClasses}`} />
                        <span className="max-w-[140px] truncate">
                          {t(`channels.${currentChannel}`)}
                        </span>
                        {selectedGame?.is_hosted && (
                          <Badge className="h-[18px] px-1.5 text-[10px] font-medium bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-200 border-0 hover:bg-purple-100 dark:hover:bg-purple-900">
                            Pro
                          </Badge>
                        )}
                        {selectedGame?.is_suspended && (
                          <AlertTriangleIcon className="size-3.5 text-destructive" />
                        )}
                        <ChevronsUpDown className="size-3.5 text-muted-foreground/60" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-64">
                      {/* All channels of the selected title */}
                      {selectedTitle.games.map((game) => {
                        const channelType = game.channel_type || 'standalone'
                        const channelColorClasses = getChannelColorClasses(channelType)
                        const isSelected = selectedGame?.id === game.id
                        return (
                          <DropdownMenuItem
                            key={game.id}
                            onClick={() => onSelectGame?.(game.id)}
                            className="flex items-center gap-2.5 py-2 cursor-pointer"
                          >
                            <Circle className={`size-2 ${channelColorClasses}`} />
                            <div className="flex-1 min-w-0">
                              <div className="font-medium truncate">{t(`channels.${channelType}`)}</div>
                              <div className="text-xs text-muted-foreground truncate">
                                {t(`channelDesc.${channelType}`)}
                              </div>
                            </div>
                            {game.is_hosted && (
                              <Badge className="h-[18px] px-1.5 text-[10px] font-medium bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-200 border-0 shrink-0">
                                Pro
                              </Badge>
                            )}
                            {isSelected && <Check className="size-4 text-primary shrink-0" />}
                          </DropdownMenuItem>
                        )
                      })}

                      {/* Add Channel Button */}
                      <DropdownMenuSeparator />
                      <CreateChannelDialog
                        titleId={selectedTitle.id}
                        existingChannels={existingChannelsForDialog}
                        onSuccess={onChannelCreated}
                      >
                        <DropdownMenuItem
                          onSelect={(e) => e.preventDefault()}
                          className="flex items-center gap-2.5 py-2 cursor-pointer text-muted-foreground hover:text-foreground"
                        >
                          <Plus className="size-4" />
                          <span>{t("createChannel")}</span>
                        </DropdownMenuItem>
                      </CreateChannelDialog>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )
              })()}
            </>
          )}
        </nav>
      </div>

      {/* Right side actions (desktop only) */}
      <div className="hidden md:flex items-center gap-1 px-4">
        <LanguageSwitcher />
        <Link href="https://docs.playkit.ai" target="_blank" rel="noopener noreferrer">
          <Button variant="ghost" size="sm" className="h-8 px-2.5 text-muted-foreground hover:text-foreground">
            <BookOpenIcon className="size-4" />
            <span className="hidden sm:inline ml-1.5">{t("documentation")}</span>
          </Button>
        </Link>

        {/* User Avatar Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button aria-label={tSidebar("profile")} className="ml-2 rounded-full outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              {user?.imageUrl ? (
                <img
                  src={user.imageUrl}
                  alt={user.firstName || "User"}
                  className="size-8 rounded-full"
                />
              ) : (
                <div className="flex size-8 items-center justify-center rounded-full bg-muted">
                  <span className="text-sm font-medium">
                    {user?.firstName?.charAt(0) || "U"}
                  </span>
                </div>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <div className="flex items-center gap-2 px-2 py-1.5">
              {user?.imageUrl ? (
                <img
                  src={user.imageUrl}
                  alt={user.firstName || "User"}
                  className="size-8 rounded-full"
                />
              ) : (
                <div className="flex size-8 items-center justify-center rounded-full bg-muted">
                  <span className="text-sm font-medium">
                    {user?.firstName?.charAt(0) || "U"}
                  </span>
                </div>
              )}
              <div className="flex flex-col">
                <span className="text-sm font-medium truncate">
                  {user?.firstName || "User"}
                </span>
                <span className="text-xs text-muted-foreground truncate">
                  {user?.primaryEmailAddress?.emailAddress}
                </span>
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setShowUserProfile(true)}>
              <UserCircle className="size-4 mr-2" />
              {tSidebar("profile")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setShowPreferences(true)}>
              <SlidersHorizontal className="size-4 mr-2" />
              {tSidebar("preferences")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => signOut()}>
              <LogOut className="size-4 mr-2" />
              {tSidebar("signOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* UserProfile Dialog */}
      <Dialog open={showUserProfile} onOpenChange={setShowUserProfile}>
        <DialogContent className="max-w-4xl p-0 bg-transparent border-0">
          <UserProfile />
        </DialogContent>
      </Dialog>

      {/* Preferences Dialog */}
      <PreferencesDialog
        open={showPreferences}
        onOpenChange={setShowPreferences}
      />
    </header>
  )
}
