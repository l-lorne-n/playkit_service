import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requireRole } from "@playkit/auth/server"
import { getTitlesWithGamesByOwner } from "@playkit/db"
import { loadStudioBootstrap } from "./_loaders"
import { AiStudioShell } from "./_components/ai-studio-shell"
import { SDKProvider } from "./_components/sdk-provider"
import { mintPlaygroundToken } from "./_lib/token"
import { buildScopeUrl, resolveScope } from "@/lib/dashboard/scope"
import { getOwnerContext } from "@/utils/owner"

export const metadata: Metadata = { title: "AI Studio · PlayKit" }
export const dynamic = "force-dynamic"

type SearchParams = {
  model?: string
  channel?: string
  title?: string
  capability?: string
}

export default async function AIStudioPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const { userId, userRole } = await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const params = await searchParams

  // Resolve Title+Channel scope against the active owner. Must use ownerId
  // (same source as layout's TitleChannelSwitcher) — see 83f2d51 for the
  // redirect-loop fix that prompted this.
  const { ownerId } = await getOwnerContext()
  const titles = await getTitlesWithGamesByOwner(ownerId).catch(() => [])
  const titleOptions = titles.map((t) => ({
    id: t.id,
    channels: (t.games ?? []).map((g) => ({ id: g.id })),
  }))
  const resolved = resolveScope(titleOptions, {
    titleId: params.title,
    channelId: params.channel,
  })

  if (resolved) {
    const needsRedirect =
      resolved.titleId !== params.title ||
      (resolved.channelId ?? undefined) !== params.channel
    if (needsRedirect) {
      const extras: Record<string, string> = {}
      if (params.model) extras.model = params.model
      if (params.capability) extras.capability = params.capability
      redirect(buildScopeUrl("/ai", resolved, extras))
    }
  }

  // No channel selected (owner has no games at all): bail out to create-flow.
  // SDK requires gameId at construction, so we can't even mount the shell.
  if (!resolved || !resolved.channelId) {
    return (
      <div className="flex h-full min-h-[40dvh] items-center justify-center p-10 text-center">
        <div>
          <h2 className="mb-2 text-lg font-semibold">还没有可用的 Channel</h2>
          <p className="text-sm text-muted-foreground">
            创建一个 Title 与 Channel 后即可使用 AI Studio。
          </p>
        </div>
      </div>
    )
  }

  const channelId = resolved.channelId
  const token = await mintPlaygroundToken(channelId, userId)
  const baseURL = process.env.NEXT_PUBLIC_API_URL ?? "https://api.playkit.ai"

  const bootstrap = await loadStudioBootstrap({
    userId,
    role: userRole,
    currentChannelId: channelId,
    searchModel: params.model ?? null,
    searchCapability: params.capability ?? null,
  })

  return (
    <SDKProvider gameId={channelId} token={token} baseURL={baseURL}>
      <AiStudioShell bootstrap={bootstrap} />
    </SDKProvider>
  )
}
