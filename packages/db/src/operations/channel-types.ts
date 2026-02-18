/**
 * Distribution Channel Types
 *
 * Defines the available distribution channels for games.
 * Each game belongs to a Title and has a specific channel type.
 *
 * Note: Channel names and descriptions are stored in i18n files.
 * Use key format: dashboard.channels.{type}.name / .description
 */

// Available distribution channels (fixed preset)
export const DISTRIBUTION_CHANNELS = [
  'standalone',       // Self-published (itch.io, own website, etc.)
  'steam_release',    // Steam full release
  'steam_demo',       // Steam demo
  'steam_playtest',   // Steam playtest
] as const

// All possible channels (for future use)
export const ALL_DISTRIBUTION_CHANNELS = [
  'standalone',
  'steam_release',
  'steam_demo',
  'steam_playtest',
  'ios',
  'android',
  'xbox',
  'playstation',
  'nintendo',
  'epic',
] as const

export type DistributionChannel = typeof DISTRIBUTION_CHANNELS[number]
export type AllDistributionChannel = typeof ALL_DISTRIBUTION_CHANNELS[number]

// Channel metadata for UI display
// Note: name/description should come from i18n, not hardcoded here
export interface ChannelInfo {
  type: AllDistributionChannel
  icon: string        // Lucide icon name
  color: string       // Tailwind color
  supportsIAP: boolean
  supportsAchievements: boolean
  requiresAppId: boolean
  parentChannel?: DistributionChannel  // Parent channel for subchannels (e.g., demo -> release)
}

export const CHANNEL_INFO: Record<AllDistributionChannel, ChannelInfo> = {
  standalone: {
    type: 'standalone',
    icon: 'Globe',
    color: 'orange',
    supportsIAP: false,
    supportsAchievements: false,
    requiresAppId: false,
  },
  steam_release: {
    type: 'steam_release',
    icon: 'Gamepad2',
    color: 'blue',
    supportsIAP: true,
    supportsAchievements: true,
    requiresAppId: true,
  },
  steam_demo: {
    type: 'steam_demo',
    icon: 'PlayCircle',
    color: 'cyan',
    supportsIAP: false,
    supportsAchievements: false,
    requiresAppId: true,
    parentChannel: 'steam_release',
  },
  steam_playtest: {
    type: 'steam_playtest',
    icon: 'TestTube',
    color: 'purple',
    supportsIAP: false,
    supportsAchievements: false,
    requiresAppId: true,
    parentChannel: 'steam_release',
  },
  ios: {
    type: 'ios',
    icon: 'Smartphone',
    color: 'gray',
    supportsIAP: true,
    supportsAchievements: true,
    requiresAppId: true,
  },
  android: {
    type: 'android',
    icon: 'Smartphone',
    color: 'green',
    supportsIAP: true,
    supportsAchievements: true,
    requiresAppId: true,
  },
  xbox: {
    type: 'xbox',
    icon: 'Gamepad2',
    color: 'green',
    supportsIAP: true,
    supportsAchievements: true,
    requiresAppId: true,
  },
  playstation: {
    type: 'playstation',
    icon: 'Gamepad2',
    color: 'blue',
    supportsIAP: true,
    supportsAchievements: true,
    requiresAppId: true,
  },
  nintendo: {
    type: 'nintendo',
    icon: 'Gamepad2',
    color: 'red',
    supportsIAP: true,
    supportsAchievements: false,
    requiresAppId: true,
  },
  epic: {
    type: 'epic',
    icon: 'Gamepad2',
    color: 'slate',
    supportsIAP: true,
    supportsAchievements: true,
    requiresAppId: true,
  },
}

/**
 * Check if a string is a valid distribution channel (enabled ones)
 */
export function isValidChannel(channel: string): channel is DistributionChannel {
  return DISTRIBUTION_CHANNELS.includes(channel as DistributionChannel)
}

/**
 * Check if a string is any known distribution channel
 */
export function isKnownChannel(channel: string): channel is AllDistributionChannel {
  return ALL_DISTRIBUTION_CHANNELS.includes(channel as AllDistributionChannel)
}

/**
 * Get channel info by type (works for all channels, including hidden ones)
 */
export function getChannelInfo(channel: AllDistributionChannel): ChannelInfo {
  return CHANNEL_INFO[channel]
}

/**
 * Check if channel has a parent channel (is a subchannel)
 */
export function hasParentChannel(channel: AllDistributionChannel): boolean {
  return !!CHANNEL_INFO[channel]?.parentChannel
}

/**
 * Get parent channel type if exists
 */
export function getParentChannel(channel: AllDistributionChannel): DistributionChannel | null {
  return CHANNEL_INFO[channel]?.parentChannel ?? null
}

/**
 * Check if channel is a Steam channel type
 */
export function isSteamChannel(channel: AllDistributionChannel): boolean {
  return channel.startsWith('steam_')
}

/**
 * Get all Steam channel types
 */
export function getSteamChannels(): DistributionChannel[] {
  return DISTRIBUTION_CHANNELS.filter(c => c.startsWith('steam_'))
}

/**
 * Get available channels for adding (exclude already used channels)
 * Only returns currently enabled channels
 */
export function getAvailableChannels(usedChannels: DistributionChannel[]): DistributionChannel[] {
  return DISTRIBUTION_CHANNELS.filter(c => !usedChannels.includes(c))
}

/**
 * Get child channels of a parent channel type
 */
export function getChildChannelTypes(parentChannel: DistributionChannel): DistributionChannel[] {
  return DISTRIBUTION_CHANNELS.filter(c => CHANNEL_INFO[c]?.parentChannel === parentChannel)
}
