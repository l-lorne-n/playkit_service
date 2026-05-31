"use client"

import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import Image from "next/image"
import Link from "next/link"

interface GameInfo { id: string; name: string; icon: string | null; description: string | null }
interface GameIntroProps { game: GameInfo; onNext: () => void }

export function GameIntro({ game, onNext }: GameIntroProps) {
  return (
    <Card className="w-full rounded-2xl border-border/60 shadow-sm">
      <CardHeader className="space-y-3 text-center">
        <div className="flex justify-center mb-2">
          {game.icon ? (
            <Image src={game.icon} alt={game.name} width={80} height={80} className="rounded-lg" />
          ) : (
            <div className="w-20 h-20 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center text-white text-3xl font-bold">{game.name.charAt(0)}</div>
          )}
        </div>
        <CardTitle className="text-2xl font-bold">Are you about to play:</CardTitle>
        <CardDescription className="text-xl font-semibold text-foreground">{game.name}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {game.description && <div className="text-sm text-muted-foreground bg-muted p-4 rounded-md">{game.description}</div>}
        <Button onClick={onNext} className="w-full" size="lg">Continue</Button>
        <div className="text-center">
          <Link href="https://playkit.ai/whatsthis" target="_blank" className="text-sm text-muted-foreground hover:text-foreground underline">What is this?</Link>
        </div>
      </CardContent>
    </Card>
  )
}
