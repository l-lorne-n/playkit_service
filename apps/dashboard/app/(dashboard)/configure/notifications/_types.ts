/**
 * Notifications 页面的客户端数据契约。
 *
 * 说明：
 * - 「告警偏好」/「通知偏好」字段在 `games` 表上以 JSONB 形式承载（兼容性考虑），
 *   actions 里写入时做了容错，字段未就绪的情况下不会抛出，读取时空值归位到 defaults。
 * - 「通知历史」直接读取平台级 `system_notifications`，和旧的 `GameNotificationsAlert` 行为一致。
 */

export type AlertPrefs = {
  webhookUrl: string
  email: string
  /** 单次开发者调用花费 USD 超过阈值即触发告警。0 = 未设置。 */
  spendThresholdUsd: number
  /** 每日总花费 USD 超过阈值即触发告警。0 = 未设置。 */
  dailyBudgetUsd: number
}

export type NotificationPrefs = {
  devGifts: boolean
  billing: boolean
  modelAvailability: boolean
}

export type NotificationHistoryItem = {
  id: string
  title: string
  message: string
  type: "info" | "warning" | "error"
  createdAt: string
}

export type NotificationsBundle = {
  ownerId: string
  channelId: string
  channelName: string
  channelType: string
  isModifiable: boolean
  alerts: AlertPrefs
  prefs: NotificationPrefs
  history: NotificationHistoryItem[]
}

export type NotificationsView =
  | { kind: "no-channel"; channels: [] }
  | {
      kind: "loaded"
      bundle: NotificationsBundle
      channels: { id: string; name: string; channelType: string | null }[]
    }
