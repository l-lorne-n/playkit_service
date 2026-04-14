export type LogTab = "system" | "admin"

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
