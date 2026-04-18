import "server-only"

import { getGamesByOwner, type Game } from "@playkit/db"
import { getOwnerContext } from "@/utils/owner"

export type BuildSummary = {
  id: string
  name: string
  channelType: string | null
  isSuspended: boolean
  isHosted: boolean
  billingTo: "player" | "developer"
  billingMode: "on_demand" | "iap" | "free"
}

export type BuildScope = {
  ownerId: string
  userId: string
  isOrganization: boolean
  builds: BuildSummary[]
  currentBuildId: string | null
  current: BuildSummary | null
}

function toSummary(g: Game): BuildSummary {
  const billingTo = g.billing_to === "developer" ? "developer" : "player"
  const rawMode = g.billing_mode as string | null | undefined
  const billingMode =
    rawMode === "iap" || rawMode === "free" ? rawMode : "on_demand"
  return {
    id: g.id,
    name: g.name ?? g.id,
    channelType: g.channel_type ?? null,
    isSuspended: Boolean(g.is_suspended),
    isHosted: Boolean(g.is_hosted),
    billingTo,
    billingMode,
  }
}

/**
 * 解析当前 Build 作用域。支持通过 `?build=<id>` 指定；否则使用最近创建的 Build。
 * 如果所在 owner 尚无任何 Build，返回空列表。
 */
export async function resolveBuildScope(
  searchBuildId: string | null | undefined,
): Promise<BuildScope> {
  const { ownerId, userId, isOrganization } = await getOwnerContext()

  const games = await getGamesByOwner(ownerId).catch(() => [])
  const builds = games.map(toSummary)

  let currentBuildId: string | null = null
  if (searchBuildId && builds.some((b) => b.id === searchBuildId)) {
    currentBuildId = searchBuildId
  } else if (builds.length > 0) {
    currentBuildId = builds[0].id
  }

  const current = currentBuildId
    ? builds.find((b) => b.id === currentBuildId) ?? null
    : null

  return {
    ownerId,
    userId,
    isOrganization,
    builds,
    currentBuildId,
    current,
  }
}

/**
 * Server Action 内部用：确认 buildId 属于当前登录者的 owner。
 * 不属于则返回 null。
 */
export async function assertBuildOwnership(
  buildId: string,
): Promise<{ ownerId: string; userId: string; build: BuildSummary } | null> {
  const { ownerId, userId } = await getOwnerContext()
  const games = await getGamesByOwner(ownerId).catch(() => [])
  const match = games.find((g) => g.id === buildId)
  if (!match) return null
  return { ownerId, userId, build: toSummary(match) }
}
