"use client"

import { Button } from "@playkit/ui"
import { CardAuth, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import Image from "next/image"
import { useTranslations } from "@/components/oauth/i18n"

interface GameInfo {
  id: string
  name: string
  icon: string | null
  description: string | null
}

interface OAuthWelcomeProps {
  game: GameInfo
  onLogin: () => void
}

export function OAuthWelcome({ game, onLogin }: OAuthWelcomeProps) {
  const { t } = useTranslations()

  return (
    <CardAuth>
      <CardHeader className="space-y-4">
        <div className="flex justify-center">
          {game.icon ? (
            <Image
              src={game.icon}
              alt={game.name}
              width={72}
              height={72}
              className="rounded-xl shadow-lg"
            />
          ) : (
            <div className="w-[72px] h-[72px] rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-3xl font-bold shadow-lg">
              {game.name.charAt(0)}
            </div>
          )}
        </div>
        <CardTitle className="text-2xl font-bold text-center">{game.name}</CardTitle>
        {game.description && (
          <CardDescription className="text-center text-base">
            {game.description}
          </CardDescription>
        )}
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="text-center text-muted-foreground text-sm leading-relaxed">
          {t('welcome_wallet_intro')}
        </div>

        <Button
          type="button"
          className="w-full transition-all duration-200 hover:shadow-md active:scale-[0.98]"
          onClick={onLogin}
        >
          {t('welcome_login_button')}
        </Button>
      </CardContent>
    </CardAuth>
  )
}
