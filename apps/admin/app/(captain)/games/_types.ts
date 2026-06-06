export type GameRow = {
  id: string
  name: string
  description: string | null
  userId: string
  createdAt: string | null
  updatedAt: string | null
  isSuspended: boolean
  suspensionReason: string | null
  discountRate: number
  isHosted: boolean
  /** 所有者类型：个人开发者(user) 或 组织(org)。用于渲染对应的内联实体部件。 */
  ownerType: "user" | "org"
  ownerDisplay: string
  ownerEmail: string | null
  ownerImage: string | null
}

export type GameListResult = {
  rows: GameRow[]
  total: number
}
