export type OrgRow = {
  id: string
  name: string
  slug: string | null
  imageUrl: string | null
  createdAt: number
  membersCount: number
  walletBalance: number
  maxOverdraft: number
  gamesCount: number
}

export type OrgListResult = {
  rows: OrgRow[]
  total: number
}
