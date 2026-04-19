/**
 * Settings — shared types.
 *
 * Safe to import from both client and server code (no server-only imports).
 */

export type SettingsBundle = {
  ownerId: string
  channelId: string
  channelName: string
  gameId: string
  gameName: string
  description: string | null
  createdAt: string
  isSuspended: boolean
  isHosted: boolean
}
