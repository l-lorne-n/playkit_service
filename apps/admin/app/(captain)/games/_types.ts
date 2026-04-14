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
  ownerDisplay: string
  ownerEmail: string | null
  ownerImage: string | null
}

export type GameListResult = {
  rows: GameRow[]
  total: number
}
