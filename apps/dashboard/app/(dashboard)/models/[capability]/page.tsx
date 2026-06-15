import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { requireDashboardAccess } from "@/utils/require-dashboard-access"
import { getTitlesWithAccessibleGames } from "@playkit/db"
import { loadStudioBootstrap } from "./_loaders"
import { ModelsPageShell, type ModelTab } from "./_components/models-page-shell"
import { mintPlaygroundToken } from "./_lib/token"
import { buildScopeUrl, resolveScope } from "@/lib/dashboard/scope"
import { getOwnerContext } from "@/utils/owner"
import type { ModelCapability } from "./_types"

const VALID_CAPABILITIES = ["text", "image", "stt", "tts", "3d"] as const
function isValidCapability(c: string): c is ModelCapability {
  return (VALID_CAPABILITIES as readonly string[]).includes(c)
}

export const dynamic = "force-dynamic"

const TITLE_BY_CAPABILITY: Record<ModelCapability, string> = {
  text: "Text Models · PlayKit",
  image: "Image Models · PlayKit",
  stt: "Speech-to-Text Models · PlayKit",
  tts: "Text-to-Speech Models · PlayKit",
  "3d": "3D Models · PlayKit",
}

type RouteParams = { capability: string }
type SearchParams = {
  model?: string
  channel?: string
  title?: string
  tab?: string
}

export async function generateMetadata({
  params,
}: {
  params: Promise<RouteParams>
}): Promise<Metadata> {
  const { capability } = await params
  if (!isValidCapability(capability)) return { title: "Models · PlayKit" }
  return { title: TITLE_BY_CAPABILITY[capability] }
}

export default async function ModelCapabilityPage({
  params,
  searchParams,
}: {
  params: Promise<RouteParams>
  searchParams: Promise<SearchParams>
}) {
  const { capability: rawCapability } = await params
  // Legacy `/models/voice` bookmarks now live under `/models/stt`.
  if (rawCapability === "voice") {
    const qs = new URLSearchParams(
      (await searchParams) as Record<string, string>,
    ).toString()
    redirect(`/models/stt${qs ? `?${qs}` : ""}`)
  }
  if (!isValidCapability(rawCapability)) notFound()
  const capability: ModelCapability = rawCapability

  const { userId, userRole } = await requireDashboardAccess()

  const search = await searchParams

  // Resolve Title/Channel scope against the active owner (org or personal).
  // Must use ownerId — same redirect-loop concern as the old /ai page.
  const { ownerId, orgRole, isOrganization } = await getOwnerContext()
  const viewMode = !isOrganization || orgRole === "org:admin" ? "all" : "my"
  const titles = await getTitlesWithAccessibleGames(ownerId, userId, viewMode).catch(() => [])
  const titleOptions = titles.map((t) => ({
    id: t.id,
    channels: (t.games ?? []).map((g) => ({ id: g.id })),
  }))
  const resolved = resolveScope(titleOptions, {
    titleId: search.title,
    channelId: search.channel,
  })

  if (resolved) {
    const needsRedirect =
      resolved.titleId !== search.title ||
      (resolved.channelId ?? undefined) !== search.channel
    if (needsRedirect) {
      const extras: Record<string, string> = {}
      if (search.model) extras.model = search.model
      if (search.tab) extras.tab = search.tab
      redirect(buildScopeUrl(`/models/${capability}`, resolved, extras))
    }
  }

  // No channel selected (owner has no games at all): empty-state view.
  // We still render the page in "Models tab" mode so users can browse the
  // catalog; Playground tab handles the missing-game case on its own.
  const channelId = resolved?.channelId ?? null
  const initialTab = resolveInitialTab(capability, search.tab)

  // Token + SDK provider only mount when we have a game to scope to.
  const token = channelId ? await mintPlaygroundToken(channelId, userId) : null
  const baseURL = process.env.NEXT_PUBLIC_API_URL ?? "https://api.playkit.ai"

  const bootstrap = await loadStudioBootstrap({
    userId,
    ownerId,
    orgRole,
    isOrganization,
    role: userRole,
    currentTitleId: resolved?.titleId ?? "",
    currentChannelId: channelId ?? "",
    searchModel: search.model ?? null,
    // capability comes from the URL segment, not a query param
    searchCapability: capability,
  })

  // Parse `?tab=`. Each capability allows a different set of tabs — sidebar
  // drill leaves are the canonical source of truth (see dashboard-nav-data.ts).
  // Unknown / disallowed values fall back to "models" (the catalog).
  // SDKProvider used to wrap the whole shell here, which forced the Models
  // catalog tab to wait on `sdk.initialize()` even though it never touches
  // the SDK. ModelsPageShell now lazy-mounts SDKProvider only inside the
  // Playground tab the first time the user visits it — see the shell.
  return (
    <ModelsPageShell
      bootstrap={bootstrap}
      capability={capability}
      initialTab={initialTab}
      hasChannel={Boolean(channelId)}
      sdkBaseURL={baseURL}
      sdkToken={token}
      sdkGameId={channelId}
    />
  )
}

function resolveInitialTab(
  capability: ModelCapability,
  raw: string | undefined,
): ModelTab {
  if (raw === "playground") return "playground"
  if (raw === "presets" && (capability === "text" || capability === "image")) {
    return "presets"
  }
  if (raw === "voices" && capability === "tts") return "voices"
  return "models"
}
