"use server"

import { revalidatePath, updateTag } from "next/cache"
import {
  deleteGame as dbDeleteGame,
  suspendGame,
  unsuspendGame,
  updateGameDiscountRate,
  hostGame,
  unhostGame,
  getGameById,
  getAllGames,
  transferGameOwner,
} from "@playkit/db"
import {
  DeleteGameSchema,
  SuspendGameSchema,
  UpdateDiscountSchema,
  ToggleHostSchema,
  TransferGameSchema,
  type DeleteGameInput,
  type SuspendGameInput,
  type UpdateDiscountInput,
  type ToggleHostInput,
  type TransferGameInput,
} from "./_schemas"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { requireActorPlatformRole, isActor } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

const MANAGERS = [
  "administrator",
  "super_admin",
  "creator",
] as const

/**
 * 防抖式游戏搜索（按名称 / id）。供 GameFilter 等选择器使用——平台游戏数以千计，
 * 绝不应一次性拉全量做下拉。
 */
export async function searchGamesAction(
  query: string,
): Promise<ActionResult<{ id: string; name: string }[]>> {
  const actor = await requireActorPlatformRole([
    "maintainer",
    ...MANAGERS,
  ])
  if (!isActor(actor)) return actor
  const q = query.trim()
  if (q.length < 2) return ok([])
  try {
    const { games } = await getAllGames({ page: 1, limit: 20, search: q })
    return ok(games.map((g) => ({ id: g.id, name: g.name })))
  } catch (err) {
    console.error("[ACTION] searchGamesAction 失败", err)
    return fail("INTERNAL", "搜索游戏失败")
  }
}

export async function toggleSuspendGame(
  input: SuspendGameInput,
): Promise<ActionResult<{ gameId: string; suspended: boolean }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(SuspendGameSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    if (data.suspended) {
      const reason = data.reason?.trim() || "管理员暂停"
      await suspendGame(data.gameId, actor.userId, reason)
    } else {
      await unsuspendGame(data.gameId, actor.userId)
    }

    await writeAudit(actor, {
      action: data.suspended ? "game_suspend" : "game_unsuspend",
      targetType: "game",
      targetId: data.gameId,
      details: { reason: data.reason ?? null },
    })

    updateTag("games")
    revalidatePath("/games")
    return ok({ gameId: data.gameId, suspended: data.suspended })
  } catch (err) {
    console.error("[ACTION] toggleSuspendGame 失败", err)
    return fail("INTERNAL", data.suspended ? "暂停失败" : "解除暂停失败")
  }
}

export async function deleteGameAction(
  input: DeleteGameInput,
): Promise<ActionResult<{ gameId: string }>> {
  const actor = await requireActorPlatformRole(["administrator", "creator"])
  if (!isActor(actor)) return actor

  const parsed = validate(DeleteGameSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await dbDeleteGame(data.gameId, undefined, actor.userId)
    await writeAudit(actor, {
      action: "game_delete",
      targetType: "game",
      targetId: data.gameId,
    })
    updateTag("games")
    revalidatePath("/games")
    return ok({ gameId: data.gameId })
  } catch (err) {
    console.error("[ACTION] deleteGameAction 失败", err)
    return fail("INTERNAL", "删除失败")
  }
}

export async function toggleHostGame(
  input: ToggleHostInput,
): Promise<ActionResult<{ gameId: string; hosted: boolean }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(ToggleHostSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    if (data.hosted) {
      await hostGame(data.gameId, actor.userId, data.reason?.trim() || "管理员托管")
    } else {
      await unhostGame(data.gameId, actor.userId)
    }

    await writeAudit(actor, {
      action: data.hosted ? "game_host" : "game_unhost",
      targetType: "game",
      targetId: data.gameId,
      details: { reason: data.reason ?? null },
    })

    updateTag("games")
    revalidatePath("/games")
    return ok({ gameId: data.gameId, hosted: data.hosted })
  } catch (err) {
    console.error("[ACTION] toggleHostGame 失败", err)
    return fail("INTERNAL", data.hosted ? "托管失败" : "取消托管失败")
  }
}

export async function transferGameAction(
  input: TransferGameInput,
): Promise<ActionResult<{ gameId: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(TransferGameSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const game = await getGameById(data.gameId)
    if (!game) return fail("NOT_FOUND", "游戏不存在")

    // 多租户模型以 owner_id 为权威所有者（user_id 已废弃）。
    const fromOwnerId = game.owner_id
    if (fromOwnerId === data.toUserId)
      return fail("VALIDATION", "不能转移给当前所有者")

    try {
      await transferGameOwner(
        data.gameId,
        fromOwnerId,
        data.toUserId,
        actor.userId,
        data.reason?.trim() || undefined,
      )
    } catch (e) {
      const m = e instanceof Error ? e.message : ""
      if (m.includes("hosted"))
        return fail("VALIDATION", "游戏正由平台托管，无法转移")
      if (m.includes("suspended"))
        return fail("VALIDATION", "已暂停的游戏无法转移")
      if (m.includes("not owned") || m.includes("not owned by"))
        return fail("VALIDATION", "源所有者与当前所有者不一致，请刷新后重试")
      throw e
    }

    await writeAudit(actor, {
      action: "game_transfer",
      targetType: "game",
      targetId: data.gameId,
      details: {
        fromOwnerId,
        toOwnerId: data.toUserId,
        reason: data.reason ?? null,
      },
    })

    updateTag("games")
    revalidatePath("/games")
    return ok({ gameId: data.gameId })
  } catch (err) {
    console.error("[ACTION] transferGameAction 失败", err)
    return fail("INTERNAL", "转移游戏失败")
  }
}

export async function updateDiscountAction(
  input: UpdateDiscountInput,
): Promise<ActionResult<{ discountRate: number }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateDiscountSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const updated = await updateGameDiscountRate(
      data.gameId,
      data.discountRate,
      actor.userId,
    )
    await writeAudit(actor, {
      action: "game_discount_update",
      targetType: "game",
      targetId: data.gameId,
      details: { discountRate: data.discountRate },
    })
    updateTag("games")
    revalidatePath("/games")
    return ok({ discountRate: Number(updated.discount_rate ?? 1) })
  } catch (err) {
    console.error("[ACTION] updateDiscountAction 失败", err)
    return fail("INTERNAL", "折扣率更新失败")
  }
}
