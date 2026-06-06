"use server"

import { revalidatePath } from "next/cache"
import { createClerkClient } from "@clerk/backend"
import {
  adjustBalance,
  ensureWallet,
  getWallet,
  getGamesByOwner,
  getTransactions,
  transactionToApiResponse,
  updateMaxOverdraft,
} from "@playkit/db"
import {
  AdjustOrgWalletSchema,
  UpdateOverdraftSchema,
  UpdateOrgSchema,
  RemoveOrgMemberSchema,
  type AdjustOrgWalletInput,
  type UpdateOverdraftInput,
  type UpdateOrgInput,
  type RemoveOrgMemberInput,
} from "./_schemas"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { requireActorPlatformRole, isActor } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

const MANAGERS = ["administrator", "super_admin", "creator"] as const
// 提高组织信用额度（透支）属于高敏感操作，沿用旧 PUT 路由的限制：仅 super_admin / creator。
const OVERDRAFT_MANAGERS = ["super_admin", "creator"] as const

/**
 * 校验组织在 Clerk 中真实存在，避免对被篡改 / 已删除的 orgId 调用
 * ensureWallet（会为任意 owner id 创建钱包行）。沿用被删除的 API 路由原有的存在性校验。
 */
async function organizationExists(orgId: string): Promise<boolean> {
  try {
    const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY! })
    await clerk.organizations.getOrganization({ organizationId: orgId })
    return true
  } catch {
    return false
  }
}

export async function setOrgMaxOverdraft(
  input: UpdateOverdraftInput,
): Promise<ActionResult<{ maxOverdraft: number }>> {
  const actor = await requireActorPlatformRole([...OVERDRAFT_MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateOverdraftSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    if (!(await organizationExists(data.orgId)))
      return fail("NOT_FOUND", "组织不存在")
    await ensureWallet(data.orgId)
    const updated = await updateMaxOverdraft(data.orgId, data.maxOverdraftUsd)
    await writeAudit(actor, {
      action: "org_overdraft_update",
      targetType: "organization",
      targetId: data.orgId,
      details: { maxOverdraftUsd: data.maxOverdraftUsd },
    })
    revalidatePath("/organizations")
    return ok({ maxOverdraft: updated.max_overdraft_usd })
  } catch (err) {
    console.error("[ACTION] setOrgMaxOverdraft 失败", err)
    return fail("INTERNAL", "透支额度更新失败")
  }
}

export async function adjustOrgWallet(
  input: AdjustOrgWalletInput,
): Promise<ActionResult<{ balanceUsd: number }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(AdjustOrgWalletSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    if (!(await organizationExists(data.orgId)))
      return fail("NOT_FOUND", "组织不存在")
    await ensureWallet(data.orgId)
    const before = await getWallet(data.orgId)
    const delta = data.operation === "add" ? data.amount : -data.amount
    const updated = await adjustBalance(
      data.orgId,
      delta,
      data.reason,
      actor.userId,
    )
    await writeAudit(actor, {
      action: "org_wallet_adjust",
      targetType: "organization",
      targetId: data.orgId,
      details: {
        operation: data.operation,
        amount: data.amount,
        reason: data.reason,
        balanceBefore: before?.balance_usd ?? 0,
        balanceAfter: updated.balance_usd,
      },
    })
    revalidatePath("/organizations")
    return ok({ balanceUsd: updated.balance_usd })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.includes("negative balance"))
      return fail("VALIDATION", "扣减金额超过当前余额")
    console.error("[ACTION] adjustOrgWallet 失败", err)
    return fail("INTERNAL", "余额调整失败")
  }
}

/**
 * 解析单个组织的简要信息（名称 / 头像），供 OrgChip 内联部件按需懒加载，
 * 避免展示 raw org id。
 */
export async function getOrgBriefAction(
  orgId: string,
): Promise<ActionResult<{ id: string; name: string; imageUrl: string | null }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor
  if (!orgId) return fail("VALIDATION", "缺少组织 ID")
  try {
    const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY! })
    const org = await clerk.organizations.getOrganization({ organizationId: orgId })
    return ok({ id: org.id, name: org.name, imageUrl: org.imageUrl ?? null })
  } catch {
    return fail("NOT_FOUND", "组织不存在")
  }
}

export async function updateOrganizationAction(
  input: UpdateOrgInput,
): Promise<ActionResult<{ orgId: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateOrgSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY! })
    await clerk.organizations.updateOrganization(data.orgId, {
      name: data.name,
      ...(data.slug ? { slug: data.slug } : {}),
    })
    await writeAudit(actor, {
      action: "org_update",
      targetType: "organization",
      targetId: data.orgId,
      details: { name: data.name, slug: data.slug ?? null },
    })
    return ok({ orgId: data.orgId })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.toLowerCase().includes("slug"))
      return fail("VALIDATION", "slug 已被占用或无效")
    console.error("[ACTION] updateOrganizationAction 失败", err)
    return fail("INTERNAL", "更新组织失败")
  }
}

export async function removeOrgMemberAction(
  input: RemoveOrgMemberInput,
): Promise<ActionResult<{ orgId: string; userId: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(RemoveOrgMemberSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY! })
    await clerk.organizations.deleteOrganizationMembership({
      organizationId: data.orgId,
      userId: data.userId,
    })
    await writeAudit(actor, {
      action: "org_member_remove",
      targetType: "organization",
      targetId: data.orgId,
      details: { removedUserId: data.userId },
    })
    return ok({ orgId: data.orgId, userId: data.userId })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.toLowerCase().includes("last") || msg.toLowerCase().includes("admin"))
      return fail("VALIDATION", "无法移除组织最后一名管理员")
    console.error("[ACTION] removeOrgMemberAction 失败", err)
    return fail("INTERNAL", "移除成员失败")
  }
}

/* ====================== 只读：组织详情 / 钱包流水 ====================== */
// 这些读操作替代已删除的 /api/admin/organizations/[orgId] 与 /wallet GET 路由，
// 供 organization-detail-modal 客户端组件调用。

export type AdminOrgWalletInfo = {
  id: string
  balance: number
  maxOverdraft: number
  totalRecharged: number
  totalConsumed: number
  isActive: boolean
}

export type AdminOrgMember = {
  userId: string
  email: string | null
  firstName: string | null
  lastName: string | null
  imageUrl: string | null
  role: string
  createdAt: number
}

export type AdminOrgGame = {
  id: string
  name: string
  description: string | null
  icon: string | null
  createdAt: string
  createdBy: string
}

export type AdminOrgDetail = {
  id: string
  name: string
  slug: string | null
  imageUrl: string | null
  createdAt: number
  wallet: AdminOrgWalletInfo | null
  members: AdminOrgMember[]
  games: AdminOrgGame[]
  gamesCount: number
  membersCount: number
}

export type AdminOrgTransaction = {
  id: string
  transaction_type: string
  amount_usd: string
  amount_display: string
  balance_after_usd: string
  description: string | null
  created_at: string
}

export async function getOrganizationDetailAction(
  orgId: string,
): Promise<ActionResult<AdminOrgDetail>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor
  if (!orgId) return fail("VALIDATION", "缺少组织 ID")

  try {
    const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY! })

    let org
    try {
      org = await clerk.organizations.getOrganization({ organizationId: orgId })
    } catch {
      return fail("NOT_FOUND", "组织不存在")
    }

    const wallet = await getWallet(orgId)

    const membershipsResponse =
      await clerk.organizations.getOrganizationMembershipList({
        organizationId: orgId,
        limit: 100,
      })

    const members: AdminOrgMember[] = await Promise.all(
      membershipsResponse.data.map(async (membership) => {
        let email: string | null = null
        let firstName: string | null = null
        let lastName: string | null = null
        let imageUrl: string | null = null
        try {
          const user = await clerk.users.getUser(
            membership.publicUserData?.userId || "",
          )
          email = user.emailAddresses[0]?.emailAddress || null
          firstName = user.firstName
          lastName = user.lastName
          imageUrl = user.imageUrl
        } catch {
          // 忽略单个用户拉取失败
        }
        return {
          userId: membership.publicUserData?.userId || "",
          email,
          firstName,
          lastName,
          imageUrl,
          role: membership.role,
          createdAt: membership.createdAt,
        }
      }),
    )

    const gamesData = await getGamesByOwner(orgId)
    const games: AdminOrgGame[] = gamesData.map((g) => ({
      id: g.id,
      name: g.name,
      description: g.description ?? null,
      icon: g.icon ?? null,
      createdAt: g.created_at,
      createdBy: g.created_by || g.initial_created_by,
    }))

    return ok({
      id: org.id,
      name: org.name,
      slug: org.slug,
      imageUrl: org.imageUrl,
      createdAt: org.createdAt,
      wallet: wallet
        ? {
            id: wallet.id,
            balance: wallet.balance_usd,
            maxOverdraft: wallet.max_overdraft_usd,
            totalRecharged: wallet.total_recharged_usd,
            totalConsumed: wallet.total_consumed_usd,
            isActive: wallet.is_active,
          }
        : null,
      members,
      games,
      gamesCount: games.length,
      membersCount: membershipsResponse.totalCount || members.length,
    })
  } catch (err) {
    console.error("[ACTION] getOrganizationDetailAction 失败", err)
    return fail("INTERNAL", "加载组织详情失败")
  }
}

export async function getOrganizationWalletAction(
  orgId: string,
  limit = 50,
): Promise<ActionResult<{ transactions: AdminOrgTransaction[] }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor
  if (!orgId) return fail("VALIDATION", "缺少组织 ID")

  try {
    if (!(await organizationExists(orgId)))
      return fail("NOT_FOUND", "组织不存在")
    await ensureWallet(orgId)
    const transactions = await getTransactions(orgId, { limit, offset: 0 })
    return ok({
      transactions: transactions.map(
        transactionToApiResponse,
      ) as AdminOrgTransaction[],
    })
  } catch (err) {
    console.error("[ACTION] getOrganizationWalletAction 失败", err)
    return fail("INTERNAL", "加载交易记录失败")
  }
}
