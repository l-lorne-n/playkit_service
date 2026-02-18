"use client"

import { DashboardDataTable } from "@/components/dashboard-data-table"

interface GameDataSectionProps {
  gameId: string
}

export function GameDataSection({ gameId }: GameDataSectionProps) {
  return <DashboardDataTable gameId={gameId} />
}
