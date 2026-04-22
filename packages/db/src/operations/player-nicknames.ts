// 玩家昵称管理相关功能
import { eq, and, desc, sql as drizzleSql } from "drizzle-orm"
import { db } from "../drizzle"
import { game_player_nicknames, games } from "../schema/schema"

export interface GamePlayerNickname {
  id: string
  game_id: string
  user_id: string
  nickname: string
  created_at: string
  updated_at: string
}

/**
 * 验证昵称格式
 * - 长度: 1-16字符
 * - 不包含特殊字符（只允许字母、数字、中文、下划线、空格）
 */
export function validateNickname(nickname: string): { valid: boolean; error?: string } {
  if (!nickname || typeof nickname !== 'string') {
    return { valid: false, error: "Nickname is required" }
  }

  const trimmed = nickname.trim()

  if (trimmed.length === 0) {
    return { valid: false, error: "Nickname cannot be empty" }
  }

  if (trimmed.length > 16) {
    return { valid: false, error: "Nickname must be 16 characters or less" }
  }

  // 只允许字母、数字、中文、下划线和空格
  // 不允许特殊字符如 @#$%^&*()[]{}|;:'"<>,./?\`~等
  const validPattern = /^[\p{L}\p{N}_\s]+$/u
  if (!validPattern.test(trimmed)) {
    return { valid: false, error: "Nickname can only contain letters, numbers, Chinese characters, underscores and spaces" }
  }

  return { valid: true }
}

/**
 * 获取玩家在特定游戏中的昵称
 */
export async function getGamePlayerNickname(
  gameId: string,
  userId: string
): Promise<string | null> {
  const result = await db
    .select({ nickname: game_player_nicknames.nickname })
    .from(game_player_nicknames)
    .where(
      and(
        eq(game_player_nicknames.game_id, gameId),
        eq(game_player_nicknames.user_id, userId)
      )
    )

  return result[0]?.nickname || null
}

/**
 * 设置玩家在特定游戏中的昵称
 * 如果已存在则更新，否则创建
 */
export async function setGamePlayerNickname(
  gameId: string,
  userId: string,
  nickname: string
): Promise<GamePlayerNickname> {
  // 验证昵称
  const validation = validateNickname(nickname)
  if (!validation.valid) {
    throw new Error(validation.error)
  }

  const trimmedNickname = nickname.trim()

  // 使用 UPSERT (INSERT ... ON CONFLICT ... UPDATE)
  const result = await db
    .insert(game_player_nicknames)
    .values({
      game_id: gameId,
      user_id: userId,
      nickname: trimmedNickname,
    })
    .onConflictDoUpdate({
      target: [game_player_nicknames.game_id, game_player_nicknames.user_id],
      set: {
        nickname: trimmedNickname,
        updated_at: drizzleSql`CURRENT_TIMESTAMP`,
      },
    })
    .returning()

  return result[0] as GamePlayerNickname
}

/**
 * 删除玩家在特定游戏中的昵称
 */
export async function deleteGamePlayerNickname(
  gameId: string,
  userId: string
): Promise<boolean> {
  const result = await db
    .delete(game_player_nicknames)
    .where(
      and(
        eq(game_player_nicknames.game_id, gameId),
        eq(game_player_nicknames.user_id, userId)
      )
    )
    .returning({ id: game_player_nicknames.id })

  return result.length > 0
}

/**
 * 获取玩家在所有游戏中的昵称
 */
export async function getAllPlayerNicknames(
  userId: string
): Promise<GamePlayerNickname[]> {
  return await db
    .select()
    .from(game_player_nicknames)
    .where(eq(game_player_nicknames.user_id, userId))
    .orderBy(desc(game_player_nicknames.updated_at)) as GamePlayerNickname[]
}

export interface PlayerGameInfo {
  game_id: string
  game_name: string
  nickname: string
  last_played: string
}

/**
 * 获取玩家游玩过的所有游戏（含游戏名称）
 */
export async function getPlayerGamesWithNames(
  userId: string
): Promise<PlayerGameInfo[]> {
  const rows = await db
    .select({
      game_id: game_player_nicknames.game_id,
      game_name: games.name,
      nickname: game_player_nicknames.nickname,
      last_played: game_player_nicknames.updated_at,
    })
    .from(game_player_nicknames)
    .innerJoin(games, eq(game_player_nicknames.game_id, games.id))
    .where(eq(game_player_nicknames.user_id, userId))
    .orderBy(desc(game_player_nicknames.updated_at))

  return rows.map((r) => ({
    game_id: r.game_id,
    game_name: r.game_name,
    nickname: r.nickname,
    last_played: r.last_played ?? "",
  }))
}
