import "server-only"

import {
  getGameMembership,
  getGamesByMember,
  getGamesByOwner,
  type Game,
} from "@playkit/db"
import { hasScope, type Scope } from "@playkit/auth/scopes"
import { getOwnerContext } from "@/utils/owner"

export type ChannelSummary = {
  id: string
  name: string
  channelType: string | null
  isSuspended: boolean
  isHosted: boolean
  billingTo: "player" | "developer"
  billingMode: "on_demand" | "iap" | "free"
  blockPlayerAiAccess: boolean
  createdAt: string
}

export type ChannelScope = {
  ownerId: string
  userId: string
  isOrganization: boolean
  channels: ChannelSummary[]
  currentChannelId: string | null
  current: ChannelSummary | null
}

export type ChannelAccessOptions = {
  scope?: Scope
  tokenCreatedBy?: string | null
}

function toSummary(g: Game): ChannelSummary {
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
    blockPlayerAiAccess: Boolean(g.block_player_ai_access),
    createdAt: g.created_at,
  }
}

/**
 * 解析当前 Channel 作用域。支持通过 `?channel=<id>` 指定；否则使用最近创建的 Channel。
 * 如果所在 owner 尚无任何 Channel，返回空列表。
 */
export async function resolveChannelScope(
  searchChannelId: string | null | undefined,
): Promise<ChannelScope> {
  const { ownerId, userId, orgRole, isOrganization } = await getOwnerContext()

  const canListAllGames = !isOrganization || orgRole === "org:admin"
  const games = await (canListAllGames
    ? getGamesByOwner(ownerId)
    : getGamesByMember(userId, ownerId)
  ).catch(() => [])
  const channels = games.map(toSummary)

  let currentChannelId: string | null = null
  if (searchChannelId && channels.some((b) => b.id === searchChannelId)) {
    currentChannelId = searchChannelId
  } else if (channels.length > 0) {
    currentChannelId = channels[0].id
  }

  const current = currentChannelId
    ? channels.find((b) => b.id === currentChannelId) ?? null
    : null

  return {
    ownerId,
    userId,
    isOrganization,
    channels,
    currentChannelId,
    current,
  }
}

/**
 * Server Action 内部用：确认 channelId 属于当前登录者的 owner。
 * 不属于则返回 null。
 */
export async function assertChannelOwnership(
  channelId: string,
  options: ChannelAccessOptions = {},
): Promise<{ ownerId: string; userId: string; orgRole: string | null; channel: ChannelSummary } | null> {
  const { ownerId, userId, orgRole, isOrganization } = await getOwnerContext()
  const canListAllGames = !isOrganization || orgRole === "org:admin"
  const games = await (canListAllGames
    ? getGamesByOwner(ownerId)
    : getGamesByMember(userId, ownerId)
  ).catch(() => [])
  const match = games.find((g) => g.id === channelId)
  if (!match) return null

  if (options.scope) {
    const gameRole = await getGameMembership(channelId, userId)
    const allowed = hasScope(
      { userId, orgRole, gameRole },
      options.scope,
      { gameId: channelId, tokenCreatedBy: options.tokenCreatedBy },
    )
    if (!allowed) return null
  }

  return { ownerId, userId, orgRole, channel: toSummary(match) }
}
