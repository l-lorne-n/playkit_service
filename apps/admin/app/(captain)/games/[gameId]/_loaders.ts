import "server-only"
import { getGameById, getLogs, listGameMembers } from "@playkit/db"

export type GameDetailMember = {
  id: string
  userId: string
  role: string
  invitedBy: string
  invitedAt: string
}

export type GameDetailLog = {
  id: string
  userId: string
  action: string
  createdAt: string
  billingMode: string | null
}

export type GameDetail = {
  id: string
  name: string
  description: string | null
  ownerId: string
  ownerType: "user" | "org"
  initialCreatedBy: string
  createdAt: string | null
  updatedAt: string | null
  isSuspended: boolean
  suspensionReason: string | null
  suspendedBy: string | null
  isHosted: boolean
  hostingReason: string | null
  hostedBy: string | null
  discountRate: number
  billingTo: string
  billingMode: string
  channelType: string
  shortName: string | null
  steamEnabled: boolean
  steamAppId: string | null
  inputModeration: { enabled: boolean; strategy: string }
  outputModeration: { enabled: boolean; strategy: string }
  blockPlayerAiAccess: boolean
}

export type GameDetailData = {
  game: GameDetail
  members: GameDetailMember[]
  logs: GameDetailLog[]
}

export async function loadGameDetail(
  gameId: string,
): Promise<GameDetailData | null> {
  const game = await getGameById(gameId)
  if (!game || game.deleted_at) return null

  const [members, logs] = await Promise.all([
    listGameMembers(gameId).catch(() => []),
    getLogs({ gameId, limit: 50 }).catch(() => []),
  ])

  return {
    game: {
      id: game.id,
      name: game.name,
      description: game.description ?? null,
      ownerId: game.owner_id,
      ownerType: game.owner_id.startsWith("org_") ? "org" : "user",
      initialCreatedBy: game.initial_created_by,
      createdAt: game.created_at ?? null,
      updatedAt: game.updated_at ?? null,
      isSuspended: Boolean(game.is_suspended),
      suspensionReason: game.suspension_reason ?? null,
      suspendedBy: game.suspended_by ?? null,
      isHosted: Boolean(game.is_hosted),
      hostingReason: game.hosting_reason ?? null,
      hostedBy: game.hosted_by ?? null,
      discountRate: Number(game.discount_rate ?? 1),
      billingTo: game.billing_to ?? "player",
      billingMode: game.billing_mode ?? "on_demand",
      channelType: (game as { channel_type?: string }).channel_type ?? "standalone",
      shortName: (game as { game_short_name?: string | null }).game_short_name ?? null,
      steamEnabled: Boolean(game.enable_steam_auth),
      steamAppId: game.steam_app_id ?? null,
      inputModeration: {
        enabled: Boolean(game.enable_input_moderation),
        strategy: game.input_moderation_strategy ?? "error",
      },
      outputModeration: {
        enabled: Boolean(game.enable_output_moderation),
        strategy: game.output_moderation_strategy ?? "error",
      },
      blockPlayerAiAccess: Boolean(game.block_player_ai_access),
    },
    members: members.map((m) => ({
      id: m.id,
      userId: m.user_id,
      role: m.game_role,
      invitedBy: m.invited_by,
      invitedAt: m.invited_at,
    })),
    logs: logs.map((l) => ({
      id: l.id,
      userId: l.user_id,
      action: l.action,
      createdAt: l.created_at,
      billingMode: l.billing_mode,
    })),
  }
}
