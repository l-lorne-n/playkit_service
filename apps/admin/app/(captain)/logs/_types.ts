export type LogTab = "system" | "admin" | "events"

export type SystemLogRow = {
  id: string
  userId: string
  gameId: string | null
  action: string
  details: unknown
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
  billedTo: string | null
  billingMode: string | null
}

export type AdminActionRow = {
  id: string
  adminUserId: string
  actionType: string
  targetType: string
  targetId: string
  details: unknown
  createdAt: string
}

export type LogUserInfo = {
  id: string
  displayName: string
  email: string | null
  imageUrl: string | null
}

export type SystemLogsResult = {
  tab: "system"
  rows: SystemLogRow[]
  total: number
  page: number
  pageSize: number
  users: Record<string, LogUserInfo>
  filters: {
    gameId: string
    /** 已选游戏名（loader 解析单个游戏，避免拉全量做下拉）。 */
    gameName: string | null
    action: string
    userId: string
    search: string
  }
}

export type AdminActionsResult = {
  tab: "admin"
  rows: AdminActionRow[]
  page: number
  pageSize: number
  users: Record<string, LogUserInfo>
  filters: {
    adminUserId: string
    actionType: string
    targetType: string
    search: string
  }
}

/**
 * 系统事件（system_events）。复用 AdminActionRow 的行形状以共享审计列与详情抽屉：
 * adminUserId←actor, actionType←event_type, targetType/targetId←target(或 subject)。
 */
export type SystemEventsResult = {
  tab: "events"
  rows: AdminActionRow[]
  page: number
  pageSize: number
  users: Record<string, LogUserInfo>
  filters: {
    eventType: string
    subjectUserId: string
    search: string
  }
}
