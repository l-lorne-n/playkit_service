"use server"

import { revalidatePath } from "next/cache"
import {
  createDeveloperToken,
  db,
  deleteToken,
  disableGameSteamAuth,
  enableGameSteamAuth,
  updateGame,
  updateGameSteamConfig,
} from "@playkit/db"
import { sql } from "@playkit/db/orm"
import {
  fail,
  isActor,
  ok,
  requireActorPlatformRole,
  validate,
  writeAudit,
  type ActionResult,
} from "@playkit/console/server"
import { assertChannelOwnership } from "../_lib/resolve-channel"
import {
  CreateTokenSchema,
  EnableSteamAuthSchema,
  RevokeTokenSchema,
  UpdateAuthBasicsSchema,
  UpdateSteamConfigSchema,
  type CreateTokenInput,
  type EnableSteamAuthInput,
  type RevokeTokenInput,
  type UpdateAuthBasicsInput,
  type UpdateSteamConfigInput,
} from "./_schemas"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

/** enable/disable Steam auth 是变更鉴权方式的动作，收紧到平台管理员。 */
const STEAM_TOGGLE_ROLES = ["administrator", "super_admin"] as const

function revalidate() {
  revalidatePath("/configure/auth")
}

/* -------------------------------------------------------------------------- */
/* 1. Basics: name / description / short_name                                  */
/* -------------------------------------------------------------------------- */

export async function updateAuthBasicsAction(
  input: UpdateAuthBasicsInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateAuthBasicsSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId)
  if (!ownership) return fail("NOT_FOUND", "Channel 不存在或无权限")
  if (ownership.channel.isSuspended) return fail("FORBIDDEN", "Channel 已被暂停")
  if (ownership.channel.isHosted) return fail("FORBIDDEN", "Channel 处于托管状态")

  try {
    // name / description 走既有的 updateGame 以保持单一真相。
    await updateGame(data.channelId, {
      name: data.name,
      description: data.description ?? null,
    })

    // short_name 不在 updateGame 的签名里，单独 UPDATE 一次。
    // DB 约束：短名必须全小写字母；schema 里已有 check 约束，我们这里同样 regex 过滤过。
    const shortName = data.shortName ?? null
    await db.execute(sql`
      UPDATE games
      SET game_short_name = ${shortName}, updated_at = NOW()
      WHERE id = ${data.channelId}
    `)

    await writeAudit(actor, {
      action: "configure_auth_basics_update",
      targetType: "game",
      targetId: data.channelId,
      details: {
        name: data.name,
        shortName,
        descriptionLength: data.description?.length ?? 0,
      },
    })

    revalidate()
    return ok({ id: data.channelId })
  } catch (err) {
    console.error("[ACTION] updateAuthBasicsAction failed", err)
    const msg = err instanceof Error ? err.message : "更新 Channel 基础信息失败"
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return fail("CONFLICT", "简短标识已被占用")
    }
    return fail("INTERNAL", msg)
  }
}

/* -------------------------------------------------------------------------- */
/* 2. Developer tokens: create / revoke                                        */
/* -------------------------------------------------------------------------- */

/**
 * 创建 Developer Token。
 *
 * 返回 `{ id }` —— 这个 id 本身就是密钥（`dev-<uuid>`），**一次性可见**，
 * 之后的加载只能看到截断显示。客户端必须负责提醒用户保存。
 */
export async function createTokenAction(
  input: CreateTokenInput,
): Promise<ActionResult<{ id: string; name: string | null }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateTokenSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId)
  if (!ownership) return fail("NOT_FOUND", "Channel 不存在或无权限")
  if (ownership.channel.isSuspended) return fail("FORBIDDEN", "Channel 已被暂停")
  if (ownership.channel.isHosted) return fail("FORBIDDEN", "Channel 处于托管状态")

  try {
    const token = await createDeveloperToken(
      data.channelId,
      actor.userId,
      data.name,
      data.scopes && data.scopes.length > 0 ? data.scopes : undefined,
      ownership.ownerId,
      data.initialBalanceUsd,
    )

    await writeAudit(actor, {
      action: "configure_token_create",
      targetType: "token",
      targetId: token.id,
      details: {
        channelId: data.channelId,
        name: data.name,
        initialBalanceUsd: data.initialBalanceUsd ?? null,
        scopes: data.scopes ?? null,
      },
    })

    revalidate()
    return ok({ id: token.id, name: token.name })
  } catch (err) {
    console.error("[ACTION] createTokenAction failed", err)
    const msg = err instanceof Error ? err.message : "创建 Token 失败"
    return fail("INTERNAL", msg)
  }
}

/**
 * 撤销 Developer Token（软删除：`is_active = false`）。
 *
 * 底层 `deleteToken(tokenId, userId)` 只允许本人撤销自己创建的 token。
 * 对于组织管理员场景，允许撤销组内任意 dev token：直接 UPDATE。
 */
export async function revokeTokenAction(
  input: RevokeTokenInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(RevokeTokenSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId)
  if (!ownership) return fail("NOT_FOUND", "Channel 不存在或无权限")
  if (ownership.channel.isSuspended) return fail("FORBIDDEN", "Channel 已被暂停")
  if (ownership.channel.isHosted) return fail("FORBIDDEN", "Channel 处于托管状态")

  try {
    // 先尝试走既有 deleteToken（带 user_uuid 校验，审计口径一致）。
    // 失败说明不是本人创建的 —— 回退到 "owner 可撤销所属 game 的任意 dev token"。
    try {
      await deleteToken(data.tokenId, actor.userId)
    } catch {
      await db.execute(sql`
        UPDATE tokens
        SET is_active = false
        WHERE id = ${data.tokenId}
          AND game_id = ${data.channelId}
          AND token_type = 'developer'
      `)
    }

    await writeAudit(actor, {
      action: "configure_token_revoke",
      targetType: "token",
      targetId: data.tokenId,
      details: { channelId: data.channelId },
    })

    revalidate()
    return ok({ id: data.tokenId })
  } catch (err) {
    console.error("[ACTION] revokeTokenAction failed", err)
    return fail("INTERNAL", "撤销 Token 失败")
  }
}

/* -------------------------------------------------------------------------- */
/* 3. Steam: enable/disable + config                                           */
/* -------------------------------------------------------------------------- */

export async function enableSteamAuthAction(
  input: EnableSteamAuthInput,
): Promise<ActionResult<{ enabled: boolean }>> {
  const actor = await requireActorPlatformRole([...STEAM_TOGGLE_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(EnableSteamAuthSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId)
  if (!ownership) return fail("NOT_FOUND", "Channel 不存在或无权限")
  if (ownership.channel.isSuspended) return fail("FORBIDDEN", "Channel 已被暂停")
  if (ownership.channel.isHosted) return fail("FORBIDDEN", "Channel 处于托管状态")

  try {
    if (data.enabled) {
      await enableGameSteamAuth(data.channelId, actor.userId)
    } else {
      await disableGameSteamAuth(data.channelId, actor.userId)
    }

    await writeAudit(actor, {
      action: data.enabled
        ? "configure_steam_auth_enable"
        : "configure_steam_auth_disable",
      targetType: "game",
      targetId: data.channelId,
      details: {},
    })

    revalidate()
    return ok({ enabled: data.enabled })
  } catch (err) {
    console.error("[ACTION] enableSteamAuthAction failed", err)
    return fail("INTERNAL", "切换 Steam 认证失败")
  }
}

export async function updateSteamConfigAction(
  input: UpdateSteamConfigInput,
): Promise<ActionResult<{ appId: string }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateSteamConfigSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId)
  if (!ownership) return fail("NOT_FOUND", "Channel 不存在或无权限")
  if (ownership.channel.isSuspended) return fail("FORBIDDEN", "Channel 已被暂停")
  if (ownership.channel.isHosted) return fail("FORBIDDEN", "Channel 处于托管状态")

  try {
    // 空字符串 → undefined，让底层保留现有 key。
    const webApiKey =
      data.webApiKey && data.webApiKey.trim().length > 0
        ? data.webApiKey.trim()
        : undefined

    await updateGameSteamConfig(data.channelId, ownership.ownerId, {
      steamAppId: data.appId,
      steamWebApiKey: webApiKey,
    })

    await writeAudit(actor, {
      action: "configure_steam_config_update",
      targetType: "game",
      targetId: data.channelId,
      details: {
        appId: data.appId,
        apiKeyChanged: !!webApiKey,
      },
    })

    revalidate()
    return ok({ appId: data.appId })
  } catch (err) {
    console.error("[ACTION] updateSteamConfigAction failed", err)
    const msg = err instanceof Error ? err.message : "更新 Steam 配置失败"
    return fail("INTERNAL", msg)
  }
}

/**
 * 便捷别名：显式的 `disable` 入口；内部复用 `enableSteamAuthAction`。
 * 单独保留是为了让客户端调用点更直观。
 */
export async function disableSteamAuthAction(input: {
  channelId: string
}): Promise<ActionResult<{ enabled: boolean }>> {
  return enableSteamAuthAction({ channelId: input.channelId, enabled: false })
}
