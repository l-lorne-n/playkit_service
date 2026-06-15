import "server-only"

import { auth } from "@clerk/nextjs/server"
import {
  db,
  ensureWallet,
  getAvailableGiftsForUser,
  getWallet,
  getRechargeRecords,
  getConsumptionRecords,
  type UnifiedTransaction,
} from "@playkit/db"
import { sql } from "@playkit/db/orm"
import { requireWalletScope } from "@/utils/wallet-scope"
import type {
  AvailableGift,
  ConsumptionRow,
  RechargeRow,
  WalletBundle,
  WalletSummary,
  WalletSpendByModel,
} from "./_types"

/**
 * 把库内礼包记录映射成 UI 用的 AvailableGift（display_name/description 支持多语言对象）。
 * 同时给钱包页和首页横幅复用，避免两处映射逻辑漂移。
 */
export function toAvailableGift(
  g: Awaited<ReturnType<typeof getAvailableGiftsForUser>>[number],
): AvailableGift {
  return {
    id: g.id,
    name: g.name,
    displayName:
      typeof g.display_name === "object" && g.display_name !== null
        ? ((g.display_name as Record<string, string>).en ??
           (g.display_name as Record<string, string>)["zh-CN"] ??
           g.name)
        : String(g.display_name ?? g.name),
    kind:
      g.gift_type === "balance" || g.gift_type === "credits" || g.gift_type === "features"
        ? g.gift_type
        : "balance",
    amount: Number(g.amount ?? 0),
    description:
      typeof g.description === "object" && g.description !== null
        ? ((g.description as Record<string, string>).en ??
           (g.description as Record<string, string>)["zh-CN"] ??
           null)
        : (g.description as string | null),
  }
}

export async function loadAvailableGifts(): Promise<AvailableGift[]> {
  const scope = await requireWalletScope("wallet:read")
  if (!scope.ok) return []

  const { userId, sessionClaims } = await auth()
  if (!userId) return []
  const ownerId = scope.ctx.ownerId
  const role = String(sessionClaims?.metadata?.role ?? "developer")
  const giftsRaw = await getAvailableGiftsForUser(ownerId, role).catch(() => [])
  return giftsRaw.map(toAvailableGift)
}

function toRechargeRow(t: UnifiedTransaction): RechargeRow {
  return {
    id: t.id,
    amountUsd: Number(t.amount_usd ?? 0),
    paymentMethod: t.payment_method ?? "unknown",
    description: t.description ?? null,
    createdAt: t.created_at ?? new Date().toISOString(),
  }
}

function toConsumptionRow(t: UnifiedTransaction): ConsumptionRow {
  return {
    id: t.id,
    amountUsd: Number(t.amount_usd ?? 0),
    modelName: t.model_name ?? null,
    gameId: t.game_id ?? null,
    description: t.description ?? null,
    createdAt: t.created_at ?? new Date().toISOString(),
  }
}

export async function loadWalletBundle(): Promise<WalletBundle | null> {
  const scope = await requireWalletScope("wallet:read")
  if (!scope.ok) return null

  const { userId, sessionClaims } = await auth()
  if (!userId) return null

  const ownerId = scope.ctx.ownerId
  const role = String(sessionClaims?.metadata?.role ?? "developer")

  await ensureWallet(ownerId)

  type SpendModelRow = {
    model_name: string
    requests: string | number
    cost_usd: string | number
  }

  const [wallet, giftsRaw, recharges, consumptions, spendByModelRes] =
    await Promise.all([
      getWallet(ownerId),
      getAvailableGiftsForUser(ownerId, role).catch(() => []),
      getRechargeRecords(ownerId, 50, 0).catch(() => []),
      getConsumptionRecords(ownerId, undefined, 50, 0).catch(() => []),
      db
        .execute<SpendModelRow>(sql`
          SELECT
            model_name,
            COUNT(*)::bigint AS requests,
            COALESCE(SUM(ABS(amount_usd::numeric)), 0)::float AS cost_usd
          FROM unified_transactions
          WHERE owner_id = ${ownerId}
            AND transaction_type = 'consumption'
            AND model_name IS NOT NULL
            AND created_at >= NOW() - INTERVAL '30 days'
          GROUP BY model_name
          ORDER BY cost_usd DESC
          LIMIT 20
        `)
        .catch(() => ({ rows: [] as SpendModelRow[] })),
    ])

  const spendByModel: WalletSpendByModel[] = spendByModelRes.rows.map((r) => ({
    modelName: r.model_name,
    requests: Number(r.requests ?? 0),
    costUsd: Number(r.cost_usd ?? 0),
  }))
  const spend30dUsd = spendByModel.reduce((s, r) => s + r.costUsd, 0)

  const summary: WalletSummary = {
    balanceUsd: Number(wallet?.balance_usd ?? 0),
    maxOverdraftUsd: Number(wallet?.max_overdraft_usd ?? 0),
    totalRechargedUsd: Number(wallet?.total_recharged_usd ?? 0),
    totalConsumedUsd: Number(wallet?.total_consumed_usd ?? 0),
    isActive: wallet?.is_active ?? false,
  }

  const availableGifts: AvailableGift[] = giftsRaw.map(toAvailableGift)

  // 近 7 天日均消费
  const sevenDaysAgo = Date.now() - 7 * 86400_000
  const recent = consumptions.filter((t) => {
    const ts = t.created_at ? new Date(t.created_at).getTime() : 0
    return ts >= sevenDaysAgo
  })
  const total7d = recent.reduce((s, t) => s + Math.abs(Number(t.amount_usd ?? 0)), 0)
  const dailyAvgUsd = total7d / 7
  const estimatedDaysLeft =
    dailyAvgUsd > 0
      ? Math.max(
          0,
          Math.floor((summary.balanceUsd + summary.maxOverdraftUsd) / dailyAvgUsd),
        )
      : null

  return {
    ownerId,
    userId,
    isOrganization: scope.ctx.isOrganization,
    summary,
    availableGifts,
    recharges: recharges.map(toRechargeRow),
    consumptions: consumptions.map(toConsumptionRow),
    dailyAvgUsd,
    estimatedDaysLeft,
    spend30dUsd,
    spendByModel,
  }
}
