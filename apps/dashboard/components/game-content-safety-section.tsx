"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Button } from "@playkit/ui/button"
import { Label } from "@playkit/ui/label"
import { Switch } from "@playkit/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui/select"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { SectionHeader } from "@playkit/ui/section-header"

interface Game {
  id: string
  name: string
  is_suspended: boolean
  is_hosted: boolean
  enable_input_moderation?: boolean
  input_moderation_strategy?: 'flag' | 'error'
  enable_output_moderation?: boolean
  output_moderation_strategy?: 'flag' | 'error'
  block_player_ai_access?: boolean
}

interface GameContentSafetySectionProps {
  game: Game
}

export function GameContentSafetySection({ game }: GameContentSafetySectionProps) {
  const t = useTranslations("dashboard.contentSafety")

  const [enableInputModeration, setEnableInputModeration] = useState(game.enable_input_moderation ?? false)
  const [inputModerationStrategy, setInputModerationStrategy] = useState<'flag' | 'error'>(game.input_moderation_strategy ?? 'error')
  const [enableOutputModeration, setEnableOutputModeration] = useState(game.enable_output_moderation ?? false)
  const [outputModerationStrategy, setOutputModerationStrategy] = useState<'flag' | 'error'>(game.output_moderation_strategy ?? 'error')
  const [blockPlayerAiAccess, setBlockPlayerAiAccess] = useState(game.block_player_ai_access ?? false)
  const [updating, setUpdating] = useState(false)

  const isGameModifiable = !game.is_suspended && !game.is_hosted

  const hasChanges =
    enableInputModeration !== (game.enable_input_moderation ?? false) ||
    inputModerationStrategy !== (game.input_moderation_strategy ?? 'error') ||
    enableOutputModeration !== (game.enable_output_moderation ?? false) ||
    outputModerationStrategy !== (game.output_moderation_strategy ?? 'error') ||
    blockPlayerAiAccess !== (game.block_player_ai_access ?? false)

  const handleSave = async () => {
    setUpdating(true)
    try {
      const response = await fetch(`/api/games/${game.id}/settings`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          enable_input_moderation: enableInputModeration,
          input_moderation_strategy: inputModerationStrategy,
          enable_output_moderation: enableOutputModeration,
          output_moderation_strategy: outputModerationStrategy,
          block_player_ai_access: blockPlayerAiAccess,
        }),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to update settings')
      }

      toast.success(t("updateSuccess"))
      setTimeout(() => window.location.reload(), 500)
    } catch (error: any) {
      toast.error(error.message || t("updateFailed"))
      console.error('Error updating content safety settings:', error)
    } finally {
      setUpdating(false)
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader title={t("title")} subtitle={t("subtitle")} />

      {/* Moderation Settings */}
      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="text-base lg:text-lg">{t("moderationSettings")}</CardTitle>
          <CardDescription className="text-sm lg:text-base">{t("moderationSettingsDesc")}</CardDescription>
          <p className="text-sm text-gray-600 mt-2">{t("moderationDescription")}</p>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            {/* Input Moderation */}
            <div className="space-y-4">
              <div className="flex items-center space-x-3">
                <Switch
                  id="input-moderation"
                  checked={enableInputModeration}
                  onCheckedChange={setEnableInputModeration}
                  disabled={!isGameModifiable || updating}
                />
                <div className="space-y-0.5">
                  <Label htmlFor="input-moderation">{t("enableInputModeration")}</Label>
                  <p className="text-xs text-gray-500">
                    {t("inputModerationHelp")}
                  </p>
                </div>
              </div>

              {enableInputModeration && (
                <div className="space-y-3 pl-10">
                  <div className="space-y-2">
                    <Label htmlFor="input-strategy" className="text-sm">
                      {t("strategy")}
                    </Label>
                    <Select
                      value={inputModerationStrategy}
                      onValueChange={(value: 'flag' | 'error') => setInputModerationStrategy(value)}
                      disabled={!isGameModifiable || updating}
                    >
                      <SelectTrigger className="max-w-md">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="flag">
                          <div className="flex flex-col items-start">
                            <span>{t("strategyFlag")}</span>
                            <span className="text-xs text-gray-500">{t("strategyFlagDesc")}</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="error">
                          <div className="flex flex-col items-start">
                            <span>{t("strategyError")}</span>
                            <span className="text-xs text-gray-500">{t("strategyErrorDesc")}</span>
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </div>

            {/* Output Moderation */}
            <div className="space-y-4">
              <div className="flex items-center space-x-3">
                <Switch
                  id="output-moderation"
                  checked={enableOutputModeration}
                  onCheckedChange={setEnableOutputModeration}
                  disabled={!isGameModifiable || updating}
                />
                <div className="space-y-0.5">
                  <Label htmlFor="output-moderation">{t("enableOutputModeration")}</Label>
                  <p className="text-xs text-gray-500">
                    {t("outputModerationHelp")}
                  </p>
                </div>
              </div>

              {enableOutputModeration && (
                <div className="space-y-3 pl-10">
                  <div className="space-y-2">
                    <Label htmlFor="output-strategy" className="text-sm">
                      {t("strategy")}
                    </Label>
                    <Select
                      value={outputModerationStrategy}
                      onValueChange={(value: 'flag' | 'error') => setOutputModerationStrategy(value)}
                      disabled={!isGameModifiable || updating}
                    >
                      <SelectTrigger className="max-w-md">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="flag">
                          <div className="flex flex-col items-start">
                            <span>{t("strategyFlag")}</span>
                            <span className="text-xs text-gray-500">{t("strategyFlagDesc")}</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="error">
                          <div className="flex flex-col items-start">
                            <span>{t("strategyError")}</span>
                            <span className="text-xs text-gray-500">{t("strategyErrorDesc")}</span>
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </div>

            {/* Save Button */}
            {hasChanges && (
              <div className="pt-4 border-t">
                <Button
                  onClick={handleSave}
                  disabled={!isGameModifiable || updating}
                  size="sm"
                >
                  {updating ? t("saving") : t("saveSettings")}
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Player AI Access Restriction */}
      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="text-base lg:text-lg">{t("accessControl")}</CardTitle>
          <CardDescription className="text-sm lg:text-base">{t("accessControlDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            <div className="flex items-center space-x-3">
              <Switch
                id="block-player-ai"
                checked={blockPlayerAiAccess}
                onCheckedChange={setBlockPlayerAiAccess}
                disabled={!isGameModifiable || updating}
              />
              <div className="space-y-0.5">
                <Label htmlFor="block-player-ai">{t("blockPlayerAiAccess")}</Label>
                <p className="text-xs text-gray-500">
                  {t("blockPlayerAiAccessHelp")}
                </p>
              </div>
            </div>

            {hasChanges && (
              <div className="pt-4 border-t">
                <Button
                  onClick={handleSave}
                  disabled={!isGameModifiable || updating}
                  size="sm"
                >
                  {updating ? t("saving") : t("saveSettings")}
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
