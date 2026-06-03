"use server"

import { revalidatePath } from "next/cache"
import { createClerkClient } from "@clerk/backend"
import {
  adjustBalance,
  ensureWallet,
  getWallet,
  updateMaxOverdraft,
} from "@playkit/db"
import {
  AdjustOrgWalletSchema,
  UpdateOverdraftSchema,
  type AdjustOrgWalletInput,
  type UpdateOverdraftInput,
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
