export type RegisteredClientRow = {
  id: string
  clientId: string
  clientName: string
  autoConsent: boolean
  allowedScopes: string[]
  allowedGameIds: string[] | null
  isActive: boolean
  createdAt: string | null
  notes: string | null
}

export type RegisteredClientListResult = {
  rows: RegisteredClientRow[]
  total: number
}
