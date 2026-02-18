import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Zap, Code, Gamepad2, Sparkles } from "lucide-react"
import Link from "next/link"
import Image from "next/image"

export default function WhatsThisPage() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-3xl w-full space-y-6">
        {/* Header */}
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <Image
              src="/logo-full-dark.png"
              alt="PlayKit.ai"
              width={400}
              height={100}
              className="h-16 w-auto"
            />
          </div>
          <p className="text-xl text-muted-foreground">
            创作AI原生游戏不该这么复杂
          </p>
        </div>

        {/* Main content */}
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">我们的愿景</CardTitle>
            <CardDescription>
              PlayKit 致力于降低 AI 游戏开发的门槛，让每一位开发者都能轻松创建出色的 AI 原生游戏体验。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Features */}
            <div className="grid gap-4">
              <div className="flex gap-3">
                <div className="flex-shrink-0">
                  <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center">
                    <Zap className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  </div>
                </div>
                <div>
                  <h3 className="font-semibold mb-1">免服务器部署</h3>
                  <p className="text-sm text-muted-foreground">
                    无需搭建和维护后端服务器，专注于游戏核心玩法开发。PlayKit 提供完整的云端基础设施支持。
                  </p>
                </div>
              </div>

              {/* <div className="flex gap-3">
                <div className="flex-shrink-0">
                  <div className="w-10 h-10 bg-purple-100 dark:bg-purple-900/30 rounded-lg flex items-center justify-center">
                    <Sparkles className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                  </div>
                </div>
                <div>
                  <h3 className="font-semibold mb-1">AI 能力集成</h3>
                  <p className="text-sm text-muted-foreground">
                    开箱即用的 AI 对话、内容生成等功能，让你的游戏轻松拥有智能交互体验。
                  </p>
                </div>
              </div> */}

              <div className="flex gap-3">
                <div className="flex-shrink-0">
                  <div className="w-10 h-10 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center">
                    <Code className="h-5 w-5 text-green-600 dark:text-green-400" />
                  </div>
                </div>
                <div>
                  <h3 className="font-semibold mb-1">简单易用的SDK</h3>
                  <p className="text-sm text-muted-foreground">
                    提供 Unity、Unreal、Web 等多平台 SDK，无需放弃既有的游戏开发经验。
                  </p>
                </div>
              </div>

              {/* <div className="flex gap-3">
                <div className="flex-shrink-0">
                  <div className="w-10 h-10 bg-orange-100 dark:bg-orange-900/30 rounded-lg flex items-center justify-center">
                    <Gamepad2 className="h-5 w-5 text-orange-600 dark:text-orange-400" />
                  </div>
                </div>
                <div>
                  <h3 className="font-semibold mb-1">统一的玩家系统</h3>
                  <p className="text-sm text-muted-foreground">
                    一次登录，畅玩所有接入 PlayKit 的游戏。
                  </p>
                </div>
              </div> */}
            </div>

            {/* What you're authorizing */}
            <div className="bg-muted p-4 rounded-lg space-y-2">
              <h3 className="font-semibold">关于授权</h3>
              <p className="text-sm text-muted-foreground">
                当您授权一款游戏访问 PlayKit 时，该游戏将能够：
              </p>
              <ul className="text-sm text-muted-foreground space-y-1 ml-4">
                <li>• 使用您的 AI 游戏积分来提供游戏功能</li>
              </ul>
              <p className="text-sm text-muted-foreground font-medium mt-3">
                您的个人信息和支付信息始终受到保护，游戏无法直接访问。
              </p>
            </div>

            {/* Footer */}
            <div className="text-center pt-4">
              <Link
                href="https://playkit.ai"
                className="text-sm text-primary hover:underline"
                target="_blank"
              >
                了解更多关于 PlayKit
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
