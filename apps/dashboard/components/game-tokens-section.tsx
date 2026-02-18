"use client"

import { GameTokensList } from "@/components/game-tokens-list"

interface GameInfo {
  id: string
  name: string
}

interface GameTokensSectionProps {
  gameId?: string
  isHosted?: boolean
  games?: GameInfo[]
}

export function GameTokensSection({ gameId, isHosted = false, games }: GameTokensSectionProps) {
  return <GameTokensList gameId={gameId} isHosted={isHosted} games={games} />
}
