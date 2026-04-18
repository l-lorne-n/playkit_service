export type TicketStatus =
  | "open"
  | "pending"
  | "in_progress"
  | "resolved"
  | "closed"
  | "expired"

export type TicketPriority = "low" | "medium" | "high" | "urgent"

export type TicketRow = {
  id: string
  ticketNumber: string
  title: string
  description: string
  categoryId: string
  categoryName: string | null
  priority: TicketPriority
  status: TicketStatus
  submitterId: string
  submitterEmail: string
  submitterName: string | null
  assignedTo: string | null
  createdAt: string
  updatedAt: string
  replyCount: number
}

export type TicketListResult = {
  rows: TicketRow[]
  total: number
  userMap: UserMap
}

export type TicketCategoryRow = {
  id: string
  name: string
  description: string | null
  icon: string | null
  color: string | null
  sortOrder: number
  isActive: boolean
}

export type CategoryMaintainerRow = {
  id: string
  categoryId: string
  userId: string
  userEmail: string
  userName: string | null
  createdAt: string
}

export type UserMap = Record<string, { name: string; email: string }>

export type TicketStatsPayload = {
  total: number
  byStatus: Record<string, number>
  byCategory: Record<string, number>
  byPriority: Record<string, number>
  recentActivity: {
    todayCreated: number
    todayResolved: number
    avgResponseTime: number
    satisfactionScore: number
  }
}
