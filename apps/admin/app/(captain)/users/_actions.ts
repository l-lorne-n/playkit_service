"use server"

import { revalidatePath, updateTag } from "next/cache"
import { createClerkClient } from "@clerk/nextjs/server"
import {
  adjustBalance,
  createDeveloperAccount,
  ensureWallet,
  getDeveloperAccount,
  getWallet,
  setWalletActive,
} from "@playkit/db"
import { ROLE_HIERARCHY, type Roles } from "@playkit/auth"
import {
  AdjustWalletSchema,
  SetBanSchema,
  UpdateUserRoleSchema,
  WalletStatusSchema,
  type AdjustWalletInput,
  type SetBanInput,
  type UpdateUserRoleInput,
  type WalletStatusInput,
} from "./_schemas"
import type { UserSearchRow } from "./_types"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { requireActorPlatformRole, isActor } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

const clerk = () =>
  createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })

const MANAGERS: Roles[] = [
  "administrator",
  "super_admin",
  "creator",
]

/**
 * 解析单个用户的简要信息（头像 / 显示名），供 UserChip 内联部件按需懒加载，
 * 这样任何只持有 userId 的地方都不必展示 raw id。
 */
export async function getUserBriefAction(
  userId: string,
): Promise<ActionResult<{ id: string; name: string; imageUrl: string | null }>> {
  const actor = await requireActorPlatformRole(MANAGERS)
  if (!isActor(actor)) return actor
  if (!userId) return fail("VALIDATION", "缺少用户 ID")
  try {
    const u = await clerk().users.getUser(userId)
    return ok({
      id: u.id,
      name:
        `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() ||
        u.emailAddresses?.[0]?.emailAddress ||
        u.id,
      imageUrl: u.imageUrl ?? null,
    })
  } catch {
    return fail("NOT_FOUND", "用户不存在")
  }
}

/**
 * 搜索用户（替代已删除的 /api/admin/users/search GET 路由）。
 * 供选择用户的场景复用，如转移游戏的「选择新主人」。
 */
export async function searchUsersAction(
  query: string,
): Promise<ActionResult<UserSearchRow[]>> {
  const actor = await requireActorPlatformRole(MANAGERS)
  if (!isActor(actor)) return actor

  const q = (query ?? "").trim()
  if (q.length < 2) return ok([])

  try {
    const cc = clerk()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let users: any[] = []
    if (q.startsWith("user_")) {
      try {
        users = [await cc.users.getUser(q)]
      } catch {
        users = []
      }
    } else {
      const res = await cc.users.getUserList({ query: q, limit: 20 })
      users = res.data
    }
    return ok(
      users.map((u) => ({
        id: u.id,
        fullName:
          `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() ||
          u.emailAddresses?.[0]?.emailAddress ||
          u.id,
        email: u.emailAddresses?.[0]?.emailAddress ?? null,
        imageUrl: u.imageUrl ?? null,
        role: (u.publicMetadata?.role ?? "player") as string,
      })),
    )
  } catch (err) {
    console.error("[ACTION] searchUsersAction 失败", err)
    return fail("INTERNAL", "搜索用户失败")
  }
}

export async function updateUserRole(
  input: UpdateUserRoleInput,
): Promise<ActionResult<{ userId: string; role: Roles }>> {
  const actor = await requireActorPlatformRole(MANAGERS)
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateUserRoleSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const cc = clerk()
  let target
  try {
    target = await cc.users.getUser(data.userId)
  } catch {
    return fail("NOT_FOUND", "找不到该用户")
  }

  const currentRole = (target.publicMetadata?.role ?? "player") as Roles
  const adminRole = actor.role

  if (data.role === "creator" && adminRole !== "creator")
    return fail("FORBIDDEN", "只有创始人可以设置创始人角色")
  if (currentRole === "creator" && data.role !== "creator" && adminRole !== "creator")
    return fail("FORBIDDEN", "只有创始人可以修改创始人角色")
  if (data.role === "super_admin" && adminRole !== "creator")
    return fail("FORBIDDEN", "只有创始人可以设置超级管理员")
  if (currentRole === "super_admin" && data.role !== "super_admin" && adminRole !== "creator")
    return fail("FORBIDDEN", "只有创始人可以修改超级管理员")
  if (
    currentRole === "administrator" &&
    adminRole === "administrator" &&
    data.role !== "administrator"
  )
    return fail("FORBIDDEN", "管理员不能降级其他管理员")
  if (adminRole === "super_admin" && currentRole === "creator")
    return fail("FORBIDDEN", "超级管理员不能修改创始人")
  if (actor.userId === data.userId && data.role === "creator")
    return fail("FORBIDDEN", "不能将自己提升为创始人")

  try {
    await cc.users.updateUserMetadata(data.userId, {
      publicMetadata: { role: data.role === "player" ? undefined : data.role },
    })

    const isDeveloperOrAbove = ROLE_HIERARCHY[data.role] >= ROLE_HIERARCHY.developer
    const wasPlayer = ROLE_HIERARCHY[currentRole] < ROLE_HIERARCHY.developer
    if (isDeveloperOrAbove && wasPlayer) {
      try {
        const existing = await getDeveloperAccount(data.userId)
        if (!existing) await createDeveloperAccount(data.userId)
      } catch (err) {
        console.error("[ACTION] createDeveloperAccount 失败", err)
      }
    }

    await writeAudit(actor, {
      action: "user_role_update",
      targetType: "user",
      targetId: data.userId,
      details: {
        oldRole: currentRole,
        newRole: data.role,
        email: target.emailAddresses?.[0]?.emailAddress,
      },
    })

    updateTag("users")
    revalidatePath("/users")
    revalidatePath(`/users/${data.userId}`)
    return ok({ userId: data.userId, role: data.role })
  } catch (err) {
    console.error("[ACTION] updateUserRole 失败", err)
    return fail("INTERNAL", "角色更新失败")
  }
}

export async function setUserBan(
  input: SetBanInput,
): Promise<ActionResult<{ userId: string; banned: boolean }>> {
  const actor = await requireActorPlatformRole(MANAGERS)
  if (!isActor(actor)) return actor

  const parsed = validate(SetBanSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const cc = clerk()
  let target
  try {
    target = await cc.users.getUser(data.userId)
  } catch {
    return fail("NOT_FOUND", "找不到该用户")
  }

  const currentRole = (target.publicMetadata?.role ?? "player") as Roles
  if (ROLE_HIERARCHY[currentRole] >= ROLE_HIERARCHY[actor.role])
    return fail("FORBIDDEN", "不能操作同级或更高权限的用户")

  try {
    if (data.banned) await cc.users.banUser(data.userId)
    else await cc.users.unbanUser(data.userId)

    await writeAudit(actor, {
      action: data.banned ? "user_ban" : "user_unban",
      targetType: "user",
      targetId: data.userId,
      details: { email: target.emailAddresses?.[0]?.emailAddress },
    })

    updateTag("users")
    revalidatePath("/users")
    revalidatePath(`/users/${data.userId}`)
    return ok({ userId: data.userId, banned: data.banned })
  } catch (err) {
    console.error("[ACTION] setUserBan 失败", err)
    return fail("INTERNAL", data.banned ? "封禁失败" : "解封失败")
  }
}

export async function adjustUserWallet(
  input: AdjustWalletInput,
): Promise<ActionResult<{ balanceUsd: number }>> {
  const actor = await requireActorPlatformRole([
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])
  if (!isActor(actor)) return actor

  const parsed = validate(AdjustWalletSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await ensureWallet(data.userId)
    const before = await getWallet(data.userId)
    const delta = data.operation === "add" ? data.amount : -data.amount
    const updated = await adjustBalance(
      data.userId,
      delta,
      data.reason,
      actor.userId,
    )

    await writeAudit(actor, {
      action: "wallet_adjust",
      targetType: "wallet",
      targetId: data.userId,
      details: {
        operation: data.operation,
        amount: data.amount,
        reason: data.reason,
        balanceBefore: before?.balance_usd ?? 0,
        balanceAfter: updated.balance_usd,
      },
    })

    revalidatePath(`/users/${data.userId}`)
    return ok({ balanceUsd: updated.balance_usd })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.includes("negative balance"))
      return fail("VALIDATION", "扣减金额超过当前余额")
    console.error("[ACTION] adjustUserWallet 失败", err)
    return fail("INTERNAL", "余额调整失败")
  }
}

export async function setUserWalletStatus(
  input: WalletStatusInput,
): Promise<ActionResult<{ isActive: boolean }>> {
  const actor = await requireActorPlatformRole([
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])
  if (!isActor(actor)) return actor

  const parsed = validate(WalletStatusSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await ensureWallet(data.userId)
    const updated = await setWalletActive(data.userId, data.active)
    await writeAudit(actor, {
      action: data.active ? "wallet_activate" : "wallet_suspend",
      targetType: "wallet",
      targetId: data.userId,
    })
    revalidatePath(`/users/${data.userId}`)
    return ok({ isActive: updated.is_active })
  } catch (err) {
    console.error("[ACTION] setUserWalletStatus 失败", err)
    return fail("INTERNAL", "钱包状态更新失败")
  }
}
