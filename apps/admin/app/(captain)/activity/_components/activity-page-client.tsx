"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@playkit/ui"
import { Gift, Percent, Users } from "lucide-react"
import type { ActivityBundle } from "../_types"
import { GiftCodesTab } from "./gift-codes-tab"
import { DeveloperGiftsTab } from "./developer-gifts-tab"
import { RechargePromotionsTab } from "./recharge-promotions-tab"

type Props = {
  bundle: ActivityBundle
  tab: string
}

export function ActivityPageClient({ bundle, tab }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const changeTab = React.useCallback(
    (nextTab: string) => {
      const next = new URLSearchParams(searchParams.toString())
      next.set("tab", nextTab)
      router.replace(`/activity?${next.toString()}`, { scroll: false })
    },
    [router, searchParams],
  )

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={changeTab}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="player-gifts">
            <Gift className="mr-2 h-4 w-4" />
            礼品码
          </TabsTrigger>
          <TabsTrigger value="developer-gifts">
            <Users className="mr-2 h-4 w-4" />
            公开赠送
          </TabsTrigger>
          <TabsTrigger value="recharge-promotions">
            <Percent className="mr-2 h-4 w-4" />
            充值促销
          </TabsTrigger>
        </TabsList>

        <TabsContent value="player-gifts" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Gift className="h-5 w-5 text-blue-600" />
                礼品码
              </CardTitle>
              <CardDescription>
                创建、编辑、停用/启用兑换积分的礼品码，并查看领取记录。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <GiftCodesTab rows={bundle.giftCodes.rows} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="developer-gifts" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5 text-green-600" />
                公开赠送（Giveaways）
              </CardTitle>
              <CardDescription>
                面向所有玩家的公开赠送活动（统一钱包），如欢迎礼包、每日奖励等。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DeveloperGiftsTab
                giftTypes={bundle.developerGifts.types}
                claims={bundle.developerGifts.claims}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="recharge-promotions" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Percent className="h-5 w-5 text-orange-600" />
                充值促销
              </CardTitle>
              <CardDescription>
                配置充值优惠活动，包括首充折扣、累充返赠等（统一钱包）。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RechargePromotionsTab
                promotions={bundle.rechargePromotions.promotions}
                claims={bundle.rechargePromotions.claims}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
