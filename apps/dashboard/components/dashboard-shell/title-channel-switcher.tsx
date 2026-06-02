"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ScrollArea,
  Separator,
  cn,
} from "@playkit/ui"
import {
  Check,
  ChevronsUpDown,
  Gamepad2,
  Radio,
  Plus,
  Globe,
} from "lucide-react"
import {
  buildScopeUrl,
  isScopeFreeRoute,
  parseScope,
  resolveScope,
  type DashboardScope,
} from "@/lib/dashboard/scope"
import { setGameViewModeAction } from "./view-mode-actions"
import { CreateTitleDialog, type CreatedTitle } from "./create-title-dialog"
import { CreateChannelDialog } from "./create-channel-dialog"

/**
 * Shape passed from the RSC layout. Mirrors `getTitlesWithGamesByOwner`,
 * but flattened to only fields the switcher renders. Keeps the client bundle
 * free of any db/schema imports.
 */
export type TitleOption = {
  id: string
  name: string
  channels: ChannelOption[]
}

export type ChannelOption = {
  id: string
  name: string
  /** `games.channel_type` — displayed as a subtle caption. */
  channelType: string | null
}

interface Props {
  titles: TitleOption[]
  /** Clerk org role — needed to show admin-only "view all" toggle. */
  orgRole?: string | null
  /** Current view mode — admin override or default 'my'. */
  viewMode?: "my" | "all"
}

/**
 * Title / Channel switcher shown in the dashboard header.
 *
 * Behaviour:
 *   - Current selection is derived from `?title=&channel=` on the URL.
 *   - If the URL's scope is missing or invalid, we resolve defaults from the
 *     titles list and `router.replace` so the URL always matches render.
 *   - Changing either value uses `router.replace` on the *current* pathname,
 *     preserving any other query params.
 */
export function TitleChannelSwitcher({ titles, orgRole, viewMode = "my" }: Props) {
  const isAdmin = orgRole === "org:admin" || orgRole == null
  const [pendingToggle, startToggle] = React.useTransition()
  const t = useTranslations("dashboard.scope")
  const router = useRouter()
  const pathname = usePathname() ?? "/"
  const searchParams = useSearchParams()

  const [titleOpen, setTitleOpen] = React.useState(false)
  const [channelOpen, setChannelOpen] = React.useState(false)
  const [createTitleOpen, setCreateTitleOpen] = React.useState(false)
  const [createChannelOpen, setCreateChannelOpen] = React.useState(false)

  const requested = React.useMemo(
    () => parseScope(searchParams ?? new URLSearchParams()),
    [searchParams],
  )
  const resolved = React.useMemo(
    () => resolveScope(titles, requested),
    [titles, requested],
  )

  // Keep URL in sync with resolved scope. We only write when the URL is
  // out-of-date to avoid redirect loops on intentional path changes.
  React.useEffect(() => {
    // Scope-free routes (wallet, tokens, sdk, settings, org, title/game
    // detail) must never carry `?title=&channel=`. Don't add scope here, and
    // strip any stale scope a bookmark/back-nav may have left — e.g. so
    // `/settings?channel=X` renders the account page, not the game-scoped one.
    if (isScopeFreeRoute(pathname)) {
      if (requested.titleId || requested.channelId) {
        const extras: Record<string, string> = {}
        searchParams?.forEach((value, key) => {
          if (key === "title" || key === "channel") return
          extras[key] = value
        })
        // Preserve any `#hash` (wallet uses `#recharge`/`#consumption` for
        // cmdk deep links) — usePathname() drops the fragment.
        const hash =
          typeof window !== "undefined" ? window.location.hash : ""
        router.replace(buildScopeUrl(pathname, {}, extras) + hash, {
          scroll: false,
        })
      }
      return
    }
    if (!resolved) return
    const sameTitle = requested.titleId === resolved.titleId
    const sameChannel =
      requested.channelId === resolved.channelId ||
      (!requested.channelId && resolved.channelId === null)
    if (sameTitle && sameChannel) return
    const extras: Record<string, string> = {}
    searchParams?.forEach((value, key) => {
      if (key === "title" || key === "channel") return
      extras[key] = value
    })
    router.replace(buildScopeUrl(pathname, resolved, extras), { scroll: false })
  }, [pathname, requested, resolved, router, searchParams])

  const currentTitle = resolved
    ? titles.find((p) => p.id === resolved.titleId)
    : undefined
  const currentChannel = currentTitle && resolved?.channelId
    ? currentTitle.channels.find((b) => b.id === resolved.channelId)
    : undefined

  const navigateToScope = React.useCallback(
    (next: DashboardScope) => {
      // From a scope-free page (wallet, settings, a different game's detail…)
      // there's no scoped URL to update in place — writing scope here would
      // just get stripped by the effect above. Take the user to the chosen
      // game's overview instead, which is what switching scope means there.
      if (isScopeFreeRoute(pathname)) {
        router.replace(buildScopeUrl("/", next), { scroll: false })
        return
      }
      const extras: Record<string, string> = {}
      searchParams?.forEach((value, key) => {
        if (key === "title" || key === "channel") return
        extras[key] = value
      })
      router.replace(buildScopeUrl(pathname, next, extras), { scroll: false })
    },
    [pathname, router, searchParams],
  )

  // After creating a title (with its first channel), select the new scope and
  // refresh so the RSC layout re-fetches the titles list that feeds this picker.
  const handleTitleCreated = React.useCallback(
    (result: CreatedTitle) => {
      router.replace(
        buildScopeUrl("/", {
          titleId: result.title.id,
          channelId: result.game.id,
        }),
      )
      router.refresh()
    },
    [router],
  )

  // After adding a channel, select it within the current title and refresh.
  const handleChannelCreated = React.useCallback(
    (game: { id: string }) => {
      if (currentTitle) {
        router.replace(
          buildScopeUrl("/", { titleId: currentTitle.id, channelId: game.id }),
        )
      }
      router.refresh()
    },
    [currentTitle, router],
  )

  // Shared dialog instances — rendered once, opened from any of the entry
  // points below. Kept outside the popovers so they don't fight the popover's
  // focus trap.
  const dialogs = (
    <>
      <CreateTitleDialog
        open={createTitleOpen}
        onOpenChange={setCreateTitleOpen}
        onCreated={handleTitleCreated}
      />
      <CreateChannelDialog
        open={createChannelOpen}
        onOpenChange={setCreateChannelOpen}
        titleId={currentTitle?.id}
        existingChannels={currentTitle?.channels ?? []}
        onCreated={handleChannelCreated}
      />
    </>
  )

  // No titles at all -> render a "create title" prompt.
  if (titles.length === 0) {
    return (
      <>
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 px-2 text-[12px]"
          onClick={() => setCreateTitleOpen(true)}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t("createTitle")}</span>
        </Button>
        {dialogs}
      </>
    )
  }

  return (
    <>
    <div className="flex items-center gap-1">
      {/* Title picker */}
      <Popover open={titleOpen} onOpenChange={setTitleOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 max-w-[7rem] gap-1.5 px-2 text-[12px] font-medium sm:max-w-[10rem]"
            aria-label={t("selectTitle")}
          >
            <Gamepad2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">
              {currentTitle?.name ?? t("selectTitle")}
            </span>
            <ChevronsUpDown className="h-3 w-3 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-0">
          <div className="px-3 pb-1.5 pt-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {t("titleLabel")}
          </div>
          <ScrollArea className="max-h-64">
            <ul className="py-1">
              {titles.map((p) => {
                const active = p.id === resolved?.titleId
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setTitleOpen(false)
                        const nextChannelId = p.channels[0]?.id ?? null
                        navigateToScope({ titleId: p.id, channelId: nextChannelId })
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] hover:bg-muted",
                        active && "bg-muted",
                      )}
                    >
                      <Check
                        className={cn(
                          "h-3.5 w-3.5 shrink-0",
                          active ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <span className="flex-1 truncate">{p.name}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {p.channels.length}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </ScrollArea>
          <Separator />
          <div className="flex flex-col gap-0.5 p-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-full justify-start gap-2 text-[12px]"
              onClick={() => {
                setTitleOpen(false)
                setCreateTitleOpen(true)
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              {t("createTitle")}
            </Button>
            {isAdmin && orgRole !== undefined ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-full justify-start gap-2 text-[12px]"
                disabled={pendingToggle}
                onClick={() => {
                  setTitleOpen(false)
                  startToggle(async () => {
                    await setGameViewModeAction(viewMode === "all" ? "my" : "all")
                  })
                }}
              >
                <Globe className="h-3.5 w-3.5" />
                <span className="flex-1 text-left">
                  {viewMode === "all" ? t("viewMyOnly") : t("viewAllOrg")}
                </span>
                {viewMode === "all" ? (
                  <Check className="h-3 w-3 text-amber-500" />
                ) : null}
              </Button>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>

      <span className="text-muted-foreground/50">/</span>

      {/* Channel picker */}
      <Popover open={channelOpen} onOpenChange={setChannelOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 max-w-[7rem] gap-1.5 px-2 text-[12px] font-medium sm:max-w-[10rem]"
            aria-label={t("selectChannel")}
            disabled={!currentTitle}
          >
            <Radio className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">
              {currentChannel?.name ?? t("selectChannel")}
            </span>
            <ChevronsUpDown className="h-3 w-3 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-0">
          <div className="px-3 pb-1.5 pt-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {t("channelLabel")}
          </div>
          {currentTitle && currentTitle.channels.length > 0 ? (
            <ScrollArea className="max-h-64">
              <ul className="py-1">
                {currentTitle.channels.map((b) => {
                  const active = b.id === resolved?.channelId
                  return (
                    <li key={b.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setChannelOpen(false)
                          navigateToScope({
                            titleId: currentTitle.id,
                            channelId: b.id,
                          })
                        }}
                        className={cn(
                          "flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] hover:bg-muted",
                          active && "bg-muted",
                        )}
                      >
                        <Check
                          className={cn(
                            "h-3.5 w-3.5 shrink-0",
                            active ? "opacity-100" : "opacity-0",
                          )}
                        />
                        <span className="flex-1 truncate">{b.name}</span>
                        {b.channelType ? (
                          <span className="shrink-0 rounded bg-muted px-1 text-[10px] text-muted-foreground">
                            {b.channelType}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </ScrollArea>
          ) : (
            <div className="px-3 py-3 text-[12px] text-muted-foreground">
              {t("noChannels")}
            </div>
          )}
          <Separator />
          <div className="p-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-full justify-start gap-2 text-[12px]"
              disabled={!currentTitle}
              onClick={() => {
                setChannelOpen(false)
                setCreateChannelOpen(true)
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              {t("createChannel")}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
    {dialogs}
    </>
  )
}
