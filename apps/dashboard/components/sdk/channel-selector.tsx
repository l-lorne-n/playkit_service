"use client"

import { Badge } from "@playkit/ui/badge"
import { useTranslations } from "next-intl"

interface ChannelInfo {
  version: string
  publishedAt: string | null
}

interface ChannelSelectorProps {
  channels: string[]
  channelLatest: Record<string, ChannelInfo>
  selectedChannel: string
  onChannelChange: (channel: string) => void
}

const CHANNEL_CONFIG: Record<string, { label: string; color: string; bgColor: string }> = {
  stable: { label: 'Stable', color: 'bg-green-500', bgColor: 'bg-green-500/10 hover:bg-green-500/20' },
  beta: { label: 'Beta', color: 'bg-blue-500', bgColor: 'bg-blue-500/10 hover:bg-blue-500/20' },
  canary: { label: 'Canary', color: 'bg-orange-500', bgColor: 'bg-orange-500/10 hover:bg-orange-500/20' },
}

export function ChannelSelector({
  channels,
  channelLatest,
  selectedChannel,
  onChannelChange,
}: ChannelSelectorProps) {
  const t = useTranslations("dashboard.sdk")

  // Only show channels that have versions available
  const availableChannels = channels.filter(ch => channelLatest[ch])

  if (availableChannels.length === 0) {
    return null
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground mr-2">{t("channel")}:</span>
      {availableChannels.map(channel => {
        const config = CHANNEL_CONFIG[channel] || { label: channel, color: 'bg-gray-500', bgColor: 'bg-gray-500/10' }
        const info = channelLatest[channel]
        const isSelected = selectedChannel === channel

        return (
          <Badge
            key={channel}
            variant={isSelected ? "default" : "outline"}
            className={`cursor-pointer transition-colors ${isSelected ? '' : config.bgColor}`}
            onClick={() => onChannelChange(channel)}
          >
            <span className={`w-2 h-2 rounded-full mr-1.5 ${config.color}`} />
            <span>{config.label}</span>
            {info && (
              <span className="ml-1.5 opacity-70 text-xs">
                {info.version}
              </span>
            )}
          </Badge>
        )
      })}
    </div>
  )
}
