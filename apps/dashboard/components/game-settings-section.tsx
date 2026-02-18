"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { CopyButton } from "@/components/copy-button"
import { EditGameDialog } from "@/components/edit-game-dialog"
import { EditIcon } from "lucide-react"
import { useTranslations, useLocale } from "next-intl"
import { formatDbTimestamp } from "@/lib/date-utils"

interface Game {
  id: string
  name: string
  description?: string | null
  user_id?: string
  created_at: string
  updated_at?: string
  is_suspended: boolean
  is_hosted: boolean
}

interface GameSettingsSectionProps {
  game: Game
}

export function GameSettingsSection({ game }: GameSettingsSectionProps) {
  const t = useTranslations("dashboard.settings")
  const locale = useLocale()

  return (
    <div className="space-y-6">
      {/* Game Basic Info Settings */}
      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="text-base lg:text-lg">{t("basicInfo")}</CardTitle>
          <CardDescription className="text-sm lg:text-base">{t("basicInfoDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-gray-700">{t("gameName")}</label>
              <div className="mt-1 text-sm text-gray-900 p-2 bg-gray-50 rounded border flex items-center justify-between">
                {game.name}
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">{t("gameId")}</label>
              <div className="mt-1 flex items-center gap-2">
                <code className="text-sm text-gray-900 p-2 bg-gray-50 rounded border flex-1 truncate">
                  {game.id}
                </code>
                <CopyButton text={game.id} />
              </div>
            </div>
            {game.description && (
              <div>
                <label className="text-sm font-medium text-gray-700">{t("gameDescription")}</label>
                <div className="mt-1 text-sm text-gray-600 p-2 bg-gray-50 rounded border">
                  {game.description}
                </div>
              </div>
            )}
            <div>
              <label className="text-sm font-medium text-gray-700">{t("createdAt")}</label>
              <div className="mt-1 text-sm text-gray-900 p-2 bg-gray-50 rounded border">
                {formatDbTimestamp(game.created_at, locale)}
              </div>
            </div>
            <div className="pt-2">
              <EditGameDialog game={game} isHosted={game.is_hosted}>
                <Button variant="outline" disabled={game.is_suspended || game.is_hosted} size="sm">
                  <EditIcon className="h-4 w-4 mr-2" />
                  {t("editInfo")}
                </Button>
              </EditGameDialog>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
