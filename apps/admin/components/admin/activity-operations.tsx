"use client"

import { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { GiftCodeManagement } from "./gift-code-management"
import { DeveloperGiftsManagement } from "./developer-gifts-management"
import { RechargePromotionsManagement } from "./recharge-promotions-management"
import { Gift, Users, Percent } from "lucide-react"

export function ActivityOperations() {
  const [activeSubTab, setActiveSubTab] = useState("player-gifts")

  return (
    <div className="space-y-6">

      {/* Sub-tabs */}
      <Tabs value={activeSubTab} onValueChange={setActiveSubTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger
            value="player-gifts"
            className="flex items-center space-x-2"
          >
            <Users className="w-4 h-4" />
            <span>玩家礼品</span>
          </TabsTrigger>
          <TabsTrigger
            value="developer-gifts"
            className="flex items-center space-x-2"
          >
            <Gift className="w-4 h-4" />
            <span>开发者礼品</span>
          </TabsTrigger>
          <TabsTrigger
            value="recharge-promotions"
            className="flex items-center space-x-2"
          >
            <Percent className="w-4 h-4" />
            <span>充值活动</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="player-gifts" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Users className="w-5 h-5 text-blue-600" />
                <span>玩家礼品管理</span>
              </CardTitle>
              <CardDescription>
                管理玩家可使用的礼品码，包括创建、发放和使用统计
              </CardDescription>
            </CardHeader>
            <CardContent>
              <GiftCodeManagement />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="developer-gifts" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Gift className="w-5 h-5 text-green-600" />
                <span>开发者礼品管理</span>
              </CardTitle>
              <CardDescription>
                管理开发者礼品系统，包括余额奖励、积分和功能权限等
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DeveloperGiftsManagement />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="recharge-promotions" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Percent className="w-5 h-5 text-orange-600" />
                <span>充值活动管理</span>
              </CardTitle>
              <CardDescription>
                配置和管理开发者充值优惠活动，包括首充折扣等
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RechargePromotionsManagement />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}