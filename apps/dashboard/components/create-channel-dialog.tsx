"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@playkit/ui/dialog"
import { Button } from "@playkit/ui/button"
import { Label } from "@playkit/ui/label"
import { Switch } from "@playkit/ui/switch"
import { RadioGroup, RadioGroupItem } from "@playkit/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui/select"
import { toast } from "sonner"
import { motion } from "framer-motion"
import { Circle, Loader2 } from "lucide-react"
import { DISTRIBUTION_CHANNELS, type DistributionChannel, type AllDistributionChannel } from "@playkit/db/operations/channel-types"

// Channel color classes for the indicator (only enabled channels)
const CHANNEL_COLOR_CLASSES: Record<DistributionChannel, string> = {
  standalone: 'fill-orange-500 text-orange-500',
  steam_release: 'fill-blue-500 text-blue-500',
  steam_demo: 'fill-cyan-500 text-cyan-500',
  steam_playtest: 'fill-purple-500 text-purple-500',
}

// Color classes for all channels (for displaying existing channels)
const ALL_CHANNEL_COLOR_CLASSES: Record<AllDistributionChannel, string> = {
  standalone: 'fill-orange-500 text-orange-500',
  steam_release: 'fill-blue-500 text-blue-500',
  steam_demo: 'fill-cyan-500 text-cyan-500',
  steam_playtest: 'fill-purple-500 text-purple-500',
  ios: 'fill-gray-500 text-gray-500',
  android: 'fill-green-500 text-green-500',
  xbox: 'fill-green-600 text-green-600',
  playstation: 'fill-blue-600 text-blue-600',
  nintendo: 'fill-red-500 text-red-500',
  epic: 'fill-slate-500 text-slate-500',
}

interface ChannelVersion {
  id: string
  name: string
  channel_type: AllDistributionChannel
}

interface CreateChannelDialogProps {
  children: React.ReactNode
  titleId: string
  existingChannels?: ChannelVersion[]
  onSuccess?: (newChannelId: string) => void
}

export function CreateChannelDialog({
  children,
  titleId,
  existingChannels = [],
  onSuccess
}: CreateChannelDialogProps) {
  const [open, setOpen] = useState(false)
  const [selectedChannel, setSelectedChannel] = useState<DistributionChannel | null>(null)
  const [syncFromChannel, setSyncFromChannel] = useState<string | null>(null)
  const [enableSync, setEnableSync] = useState(false)
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const t = useTranslations("dashboard.header")

  // Get available channels (exclude already used ones)
  // Cast to any[] because usedChannels might contain AllDistributionChannel values
  const usedChannels = existingChannels.map(c => c.channel_type) as string[]
  const availableChannels = DISTRIBUTION_CHANNELS.filter(c => !usedChannels.includes(c))

  // Reset form when dialog opens
  useEffect(() => {
    if (open) {
      setSelectedChannel(availableChannels[0] || null)
      setSyncFromChannel(existingChannels[0]?.id || null)
      setEnableSync(false)
    }
  }, [open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedChannel) return

    setLoading(true)
    try {
      const response = await fetch(`/api/titles/${titleId}/channels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelType: selectedChannel,
          syncFromGameId: enableSync ? syncFromChannel : null
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || "创建渠道失败")
      }

      const data = await response.json()
      toast.success(t("createChannel"), {
        description: `${t(`channels.${selectedChannel}`)} ${t("channelCreatedSuccess")}`,
      })

      setOpen(false)
      onSuccess?.(data.game.id)
      router.refresh()
    } catch (error) {
      toast.error("创建失败", {
        description: error instanceof Error ? error.message : "未知错误",
      })
    } finally {
      setLoading(false)
    }
  }

  // No available channels
  if (availableChannels.length === 0) {
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>{children}</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("createChannel")}</DialogTitle>
            <DialogDescription>
              所有渠道都已创建，没有可用的渠道类型。
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end">
            <Button variant="outline" onClick={() => setOpen(false)}>
              关闭
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-[480px]">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <DialogHeader>
            <DialogTitle>{t("createChannel")}</DialogTitle>
            <DialogDescription>
              为游戏添加新的分发渠道版本
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-6 mt-4">
            {/* Channel Selection */}
            <div className="space-y-3">
              <Label>选择渠道类型</Label>
              <RadioGroup
                value={selectedChannel || undefined}
                onValueChange={(value) => setSelectedChannel(value as DistributionChannel)}
                className="grid grid-cols-2 gap-2"
              >
                {availableChannels.map((channel) => {
                  const colorClass = CHANNEL_COLOR_CLASSES[channel]
                  return (
                    <Label
                      key={channel}
                      htmlFor={channel}
                      className={`flex items-center gap-3 p-3 border rounded-lg cursor-pointer transition-colors hover:bg-accent/50 ${
                        selectedChannel === channel ? 'border-primary bg-accent/30' : 'border-border'
                      }`}
                    >
                      <RadioGroupItem value={channel} id={channel} className="sr-only" />
                      <Circle className={`size-3 ${colorClass}`} />
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-sm truncate">{t(`channels.${channel}`)}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {t(`channelDesc.${channel}`)}
                        </div>
                      </div>
                    </Label>
                  )
                })}
              </RadioGroup>
            </div>

            {/* Sync Configuration */}
            {existingChannels.length > 0 && (
              <div className="space-y-3 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="enable-sync">同步配置</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      从已有渠道复制配置设置
                    </p>
                  </div>
                  <Switch
                    id="enable-sync"
                    checked={enableSync}
                    onCheckedChange={setEnableSync}
                  />
                </div>

                {enableSync && (
                  <div className="space-y-2">
                    <Label htmlFor="sync-source">从哪个渠道同步</Label>
                    <Select
                      value={syncFromChannel || undefined}
                      onValueChange={setSyncFromChannel}
                    >
                      <SelectTrigger id="sync-source">
                        <SelectValue placeholder="选择源渠道" />
                      </SelectTrigger>
                      <SelectContent>
                        {existingChannels.map((channel) => {
                          const colorClass = ALL_CHANNEL_COLOR_CLASSES[channel.channel_type]
                          return (
                            <SelectItem key={channel.id} value={channel.id}>
                              <div className="flex items-center gap-2">
                                <Circle className={`size-2 ${colorClass}`} />
                                <span>{t(`channels.${channel.channel_type}`)}</span>
                              </div>
                            </SelectItem>
                          )
                        })}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            )}

            {/* Actions */}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={loading || !selectedChannel}>
                {loading ? (
                  <>
                    <Loader2 className="size-4 mr-2 animate-spin" />
                    创建中...
                  </>
                ) : (
                  "创建渠道"
                )}
              </Button>
            </div>
          </form>
        </motion.div>
      </DialogContent>
    </Dialog>
  )
}
