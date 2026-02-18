"use client"

import { useState, useEffect } from "react"
import { useSearchParams } from "next/navigation"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui/tabs"
import { GameTokensList } from "@/components/game-tokens-list"
import { EditGameDialog } from "@/components/edit-game-dialog"
import { GameActivityCharts } from "@/components/game-activity-charts"
import { AvailableModelsList } from "@/components/available-models-list"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Button } from "@playkit/ui/button"
import { Badge } from "@playkit/ui/badge"
import {
  HomeIcon,
  KeyIcon,
  SettingsIcon,
  EditIcon,
  Bot,
} from "lucide-react"

interface Game {
  id: string
  name: string
  description?: string | null
  user_id: string
  created_at: string
  updated_at: string
  is_suspended: boolean
  suspended_by: string | null
  suspended_at: string | null
  suspension_reason: string | null
  is_hosted: boolean
  discount_rate?: number
}

interface GameDetailTabsProps {
  game: Game
  isGameModifiable: boolean
}

export function GameDetailTabs({
  game,
  isGameModifiable
}: GameDetailTabsProps) {
  const searchParams = useSearchParams()
  const [activeTab, setActiveTab] = useState("overview")

  // 从URL参数设置默认tab
  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab && ['overview', 'models', 'tokens', 'settings'].includes(tab)) {
      setActiveTab(tab)
    }
  }, [searchParams])

  // Helper function to safely convert discount rate to number
  function getDiscountRateAsNumber(discountRate: any): number {
    if (typeof discountRate === "number" && !isNaN(discountRate)) {
      return discountRate
    }
    if (typeof discountRate === "string") {
      const parsed = Number.parseFloat(discountRate)
      if (!isNaN(parsed)) {
        return parsed
      }
    }
    return 1.0 // Default to standard rate
  }

  // Helper function to format discount rate display
  function formatDiscountRate(rate: any): string {
    const numRate = getDiscountRateAsNumber(rate)

    if (numRate === 1.0) {
      return "标准费率"
    } else if (numRate < 1.0) {
      const discount = ((1 - numRate) * 100).toFixed(0)
      return `${discount}% 折扣`
    } else {
      const multiplier = numRate.toFixed(1)
      return `${multiplier}x 倍率`
    }
  }

  // Helper function to get badge variant based on discount rate
  function getDiscountBadgeVariant(rate: any): "outline" | "secondary" | "destructive" {
    const numRate = getDiscountRateAsNumber(rate)

    if (numRate === 1.0) {
      return "outline"
    } else if (numRate < 1.0) {
      return "secondary" // Green-ish for discounts
    } else {
      return "destructive" // Red for higher rates
    }
  }

  // Get the numeric discount rate for calculations
  const numericDiscountRate = getDiscountRateAsNumber(game.discount_rate)

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6 lg:space-y-8">
      <div className="border-b border-gray-200">
        <div className="overflow-x-auto scrollbar-hide">
          <TabsList className="bg-transparent h-auto p-0 space-x-4 lg:space-x-8 min-w-max">
            <TabsTrigger
              value="overview"
              className="bg-transparent border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:bg-transparent rounded-none px-0 pb-3 lg:pb-4 flex items-center space-x-1 lg:space-x-2 whitespace-nowrap"
            >
              <HomeIcon className="h-4 w-4" />
              <span className="text-sm lg:text-base">概览</span>
            </TabsTrigger>
            <TabsTrigger
              value="models"
              className="bg-transparent border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:bg-transparent rounded-none px-0 pb-3 lg:pb-4 flex items-center space-x-1 lg:space-x-2 whitespace-nowrap"
            >
              <Bot className="h-4 w-4" />
              <span className="text-sm lg:text-base">可用模型</span>
            </TabsTrigger>
            <TabsTrigger
              value="tokens"
              className="bg-transparent border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:bg-transparent rounded-none px-0 pb-3 lg:pb-4 flex items-center space-x-1 lg:space-x-2 whitespace-nowrap"
            >
              <KeyIcon className="h-4 w-4" />
              <span className="text-sm lg:text-base">开发者Key</span>
            </TabsTrigger>
            <TabsTrigger
              value="settings"
              className="bg-transparent border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:bg-transparent rounded-none px-0 pb-3 lg:pb-4 flex items-center space-x-1 lg:space-x-2 whitespace-nowrap"
            >
              <SettingsIcon className="h-4 w-4" />
              <span className="text-sm lg:text-base">设置</span>
            </TabsTrigger>
          </TabsList>
        </div>
      </div>

      <TabsContent value="overview" className="space-y-6 lg:space-y-8 mt-6 lg:mt-8">
        <div className="space-y-6 lg:space-y-8">
          {/* Activity Charts Section */}
          <div>
            <h2 className="text-lg font-semibold mb-4">数据信息</h2>
            <GameActivityCharts gameId={game.id} />
          </div>
          
          {/* Quick Start Guide */}
          {/* <QuickStartGuide proxyUrl={proxyUrl} gameId={game.id} /> */}
          
          {/* Pricing Info - Only show if there's a discount */}
          {numericDiscountRate < 1 && (
            <div className="max-w-md">
              <Card className="shadow-sm border-gray-200">
                <CardHeader className="pb-3 lg:pb-4">
                  <CardTitle className="text-base lg:text-lg font-semibold text-gray-900 flex flex-col lg:flex-row lg:items-center space-y-2 lg:space-y-0 lg:space-x-2">
                    <span>计费信息</span>
                    <Badge variant={getDiscountBadgeVariant(game.discount_rate)} className="text-xs w-fit">
                      {formatDiscountRate(game.discount_rate)}
                    </Badge>
                  </CardTitle>
                  <CardDescription className="text-sm lg:text-base text-gray-600">当前游戏享有特殊计费优惠</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="bg-gray-50 p-3 lg:p-4 rounded-lg border border-gray-200">
                      <div className="text-sm space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-gray-600">费率系数:</span>
                          <span className="font-medium">{numericDiscountRate}x</span>
                        </div>
                        <div className="text-xs text-gray-500 mt-2">
                          享受 {((1 - numericDiscountRate) * 100).toFixed(0)}% 折扣
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </TabsContent>

      <TabsContent value="models" className="space-y-4 lg:space-y-6 mt-6 lg:mt-8">
        <AvailableModelsList gameId={game.id} />
      </TabsContent>

      <TabsContent value="tokens" className="space-y-4 lg:space-y-6 mt-6 lg:mt-8">
        <GameTokensList gameId={game.id} isHosted={game.is_hosted} />
      </TabsContent>

      <TabsContent value="settings" className="space-y-4 lg:space-y-6 mt-6 lg:mt-8">
        <div className="space-y-4 lg:space-y-6">
          {/* Game Basic Info Settings */}
          <Card>
            <CardHeader className="pb-3 lg:pb-4">
              <CardTitle className="text-base lg:text-lg">基本信息</CardTitle>
              <CardDescription className="text-sm lg:text-base">修改游戏的基本信息</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-gray-700">游戏名称</label>
                  <div className="mt-1 text-sm text-gray-900 p-2 bg-gray-50 rounded border">
                    {game.name}
                  </div>
                </div>
                {game.description && (
                  <div>
                    <label className="text-sm font-medium text-gray-700">游戏描述</label>
                    <div className="mt-1 text-sm text-gray-600 p-2 bg-gray-50 rounded border">
                      {game.description}
                    </div>
                  </div>
                )}
                <div className="pt-2">
                  <EditGameDialog game={game} isHosted={game.is_hosted}>
                    <Button variant="outline" disabled={!isGameModifiable} size="sm">
                      <EditIcon className="h-4 w-4 mr-2" />
                      编辑信息
                    </Button>
                  </EditGameDialog>
                </div>
              </div>
            </CardContent>
          </Card>

        </div>
      </TabsContent>
    </Tabs>
  )
}