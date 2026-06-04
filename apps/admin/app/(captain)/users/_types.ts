import type { Roles } from "@playkit/auth"

export type UserListRow = {
  id: string
  email: string | null
  fullName: string
  imageUrl: string | null
  role: Roles
  createdAt: number
  lastSignInAt: number | null
  emailVerified: boolean
  banned: boolean
}

export type UserListResult = {
  rows: UserListRow[]
  total: number
}

export type UserDetail = UserListRow & {
  phoneNumber: string | null
  firstName: string | null
  lastName: string | null
}

export type WalletSnapshot = {
  balanceUsd: number
  totalRechargedUsd: number
  totalConsumedUsd: number
  isActive: boolean
} | null

export type UserGameRow = {
  id: string
  name: string
  isSuspended: boolean
  isHosted: boolean
  createdAt: string | null
}

export type UserSearchRow = {
  id: string
  fullName: string
  email: string | null
  imageUrl: string | null
  role: string
}
