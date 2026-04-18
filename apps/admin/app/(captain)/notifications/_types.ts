export type NotificationType = "info" | "warning" | "error"

export type NotificationTimeRange = {
  start: string
  end: string
}

export type NotificationConditionsDTO = {
  model_names?: string[]
  game_ids?: string[]
  developer_ids?: string[]
  time_range?: NotificationTimeRange
}

export type NotificationRow = {
  id: string
  title: string
  message: string
  type: NotificationType
  isActive: boolean
  conditions: NotificationConditionsDTO
  createdBy: string
  startTime: string | null
  endTime: string | null
  createdAt: string
  updatedAt: string
}

export type NotificationListResult = {
  rows: NotificationRow[]
  total: number
}

export type GameOption = { id: string; name: string }
export type ModelOption = { name: string; type: string }
