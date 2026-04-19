import "server-only"

import {
  getActiveNotificationsForGame,
  getGameById,
} from "@playkit/db"
import { resolveChannelScope } from "../_lib/resolve-channel"
import type {
  AlertPrefs,
  NotificationHistoryItem,
  NotificationPrefs,
  NotificationsView,
} from "./_types"

const DEFAULT_ALERTS: AlertPrefs = {
  webhookUrl: "",
  email: "",
  spendThresholdUsd: 0,
  dailyBudgetUsd: 0,
}

const DEFAULT_PREFS: NotificationPrefs = {
  devGifts: true,
  billing: true,
  modelAvailability: true,
}

/** 把 JSONB 里的任意结构收敛成两个前端友好的对象。 */
function extractSettings(raw: unknown): {
  alerts: AlertPrefs
  prefs: NotificationPrefs
} {
  if (!raw || typeof raw !== "object") {
    return { alerts: DEFAULT_ALERTS, prefs: DEFAULT_PREFS }
  }
  const obj = raw as Record<string, unknown>
  const alertsRaw = (obj.alerts ?? {}) as Record<string, unknown>
  const prefsRaw = (obj.prefs ?? {}) as Record<string, unknown>

  const alerts: AlertPrefs = {
    webhookUrl:
      typeof alertsRaw.webhookUrl === "string" ? alertsRaw.webhookUrl : "",
    email: typeof alertsRaw.email === "string" ? alertsRaw.email : "",
    spendThresholdUsd:
      typeof alertsRaw.spendThresholdUsd === "number"
        ? alertsRaw.spendThresholdUsd
        : 0,
    dailyBudgetUsd:
      typeof alertsRaw.dailyBudgetUsd === "number"
        ? alertsRaw.dailyBudgetUsd
        : 0,
  }

  const prefs: NotificationPrefs = {
    devGifts:
      typeof prefsRaw.devGifts === "boolean"
        ? prefsRaw.devGifts
        : DEFAULT_PREFS.devGifts,
    billing:
      typeof prefsRaw.billing === "boolean"
        ? prefsRaw.billing
        : DEFAULT_PREFS.billing,
    modelAvailability:
      typeof prefsRaw.modelAvailability === "boolean"
        ? prefsRaw.modelAvailability
        : DEFAULT_PREFS.modelAvailability,
  }

  return { alerts, prefs }
}

function toHistory(n: {
  id: string
  title: string
  message: string
  type: string
  created_at: string
}): NotificationHistoryItem {
  const type: NotificationHistoryItem["type"] =
    n.type === "error" || n.type === "warning" ? n.type : "info"
  return {
    id: n.id,
    title: n.title,
    message: n.message,
    type,
    createdAt: n.created_at,
  }
}

export async function loadNotificationsView(
  searchChannelId: string | null,
): Promise<NotificationsView> {
  const scope = await resolveChannelScope(searchChannelId)

  if (!scope.current) {
    return { kind: "no-channel", channels: [] }
  }

  const game = await getGameById(scope.current.id, scope.ownerId).catch(
    () => null,
  )

  // 平台通知历史：和旧 `GameNotificationsAlert` 一致的取法。
  // 没有开发者 ID + 模型列表时传空数组，会得到"全局通知"的部分。
  const rawHistory = await getActiveNotificationsForGame(
    scope.current.id,
    scope.userId,
    [],
  ).catch(() => [])

  const { alerts, prefs } = extractSettings(game?.notification_settings)

  return {
    kind: "loaded",
    bundle: {
      ownerId: scope.ownerId,
      channelId: scope.current.id,
      channelName: scope.current.name,
      channelType: scope.current.channelType ?? "standalone",
      isModifiable: !scope.current.isSuspended && !scope.current.isHosted,
      alerts,
      prefs,
      history: rawHistory.map((n) =>
        toHistory({
          id: n.id,
          title: typeof n.title === "string" ? n.title : String(n.title ?? ""),
          message:
            typeof n.message === "string"
              ? n.message
              : String(n.message ?? ""),
          type: String(n.type ?? "info"),
          created_at: n.created_at,
        }),
      ),
    },
    channels: scope.channels.map((b) => ({
      id: b.id,
      name: b.name,
      channelType: b.channelType,
    })),
  }
}
