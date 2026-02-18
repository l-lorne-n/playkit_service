"use client"

import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import Image from "next/image"
import Link from "next/link"

interface GameInfo {
  id: string
  name: string
  icon: string | null
  description: string | null
}

interface GameIntroProps {
  game: GameInfo
  onNext: () => void
}

export function GameIntro({ game, onNext }: GameIntroProps) {
  return (
    <Card className="w-full max-w-md">
      <CardHeader className="space-y-3 text-center">
        <div className="flex justify-center mb-2">
          {game.icon ? (
            <Image
              src={game.icon}
              alt={game.name}
              width={80}
              height={80}
              className="rounded-lg"
            />
          ) : (
            <div className="w-20 h-20 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center text-white text-3xl font-bold">
              {game.name.charAt(0)}
            </div>
          )}
        </div>
        <CardTitle className="text-2xl font-bold">您正准备游玩：</CardTitle>
        <CardDescription className="text-xl font-semibold text-foreground">
          {game.name}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Game description */}
        {game.description && (
          <div className="text-sm text-muted-foreground bg-muted p-4 rounded-md">
            {game.description}
          </div>
        )}

        {/* Next button */}
        <Button
          onClick={onNext}
          className="w-full"
          size="lg"
        >
          下一步
        </Button>

        {/* What's this link */}
        <div className="text-center">
          <Link
            href="/whatsthis"
            target="_blank"
            className="text-sm text-muted-foreground hover:text-foreground underline"
          >
            这是什么？
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}
