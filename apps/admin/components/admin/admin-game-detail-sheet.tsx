"use client"

import { useState } from "react"
import { getResponseErrorMessage } from "@/lib/api-error-utils"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Textarea } from "@playkit/ui"
import { Checkbox } from "@playkit/ui"
import { Input } from "@playkit/ui"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@playkit/ui"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@playkit/ui"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@playkit/ui"
import {
  UserIcon,
  CalendarIcon,
  SettingsIcon,
  ScrollTextIcon,
  BanIcon,
  PlayIcon,
  UserCheckIcon,
  AlertTriangleIcon,
  CloudIcon,
  PercentIcon,
  Shield,
  Zap,
  Database,
  Calculator,
  TrendingUp,
  Clock,
  Eye,
} from "lucide-react"
import { EditGameDialog } from "@/components/edit-game-dialog"
import { AvailableModelsList } from "@/components/available-models-list"
import { CopyButton } from "@/components/copy-button"
import { UserSearchDialog } from "@/components/shared/user-search-dialog"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { UserDisplay } from "@/components/user-display"

interface Game {
  id: string
  name: string
  user_id: string
  created_at: string
  updated_at: string
  is_suspended?: boolean
  suspended_by?: string | null
  suspended_at?: string | null
  suspension_reason?: string | null
  is_hosted?: boolean
  hosted_by?: string | null
  hosted_at?: string | null
  hosting_reason?: string | null
  discount_rate?: number
  enable_steam_auth?: boolean
  steam_app_id?: string | null
  steam_web_api_key?: string | null
}

interface AdminGameDetailSheetProps {
  game: Game
  children: React.ReactNode
  onGameUpdated?: () => void
}

// UserInfo interface matching UserSearchDialog's type
interface UserInfo {
  id: string
  email: string | null
  phoneNumber?: string | null
  firstName: string | null
  lastName: string | null
}

export function AdminGameDetailSheet({ game, children, onGameUpdated }: AdminGameDetailSheetProps) {
  const [open, setOpen] = useState(false)
  const [suspendReason, setSuspendReason] = useState("")
  const [hostReason, setHostReason] = useState("")
  const [revokeTokens, setRevokeTokens] = useState(false)
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  const [transferReason, setTransferReason] = useState("")
  const [selectedUser, setSelectedUser] = useState<UserInfo | null>(null)
  const [showTransferConfirm, setShowTransferConfirm] = useState(false)

  const proxyUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/proxy/${game.id}/v1`

  // Helper function to safely convert discount rate to number
  const getDiscountRateAsNumber = (rate: any): number => {
    if (typeof rate === "number" && !isNaN(rate)) {
      return rate
    }
    if (typeof rate === "string") {
      const parsed = Number.parseFloat(rate)
      return !isNaN(parsed) ? parsed : 1.0
    }
    return 1.0
  }

  // Helper function to format discount rate display
  const formatDiscountRate = (rate: any) => {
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
  const getDiscountBadgeVariant = (rate: any): "outline" | "secondary" | "destructive" => {
    const numRate = getDiscountRateAsNumber(rate)
    if (numRate === 1.0) {
      return "outline"
    } else if (numRate < 1.0) {
      return "secondary"
    } else {
      return "destructive"
    }
  }

  const [discountRate, setDiscountRate] = useState(() => {
    return getDiscountRateAsNumber(game.discount_rate)
  })

  // 平均成本计算相关状态
  const [costCalculation, setCostCalculation] = useState<{
    calculating: boolean
    result: any | null
    showDetails: boolean
  }>({
    calculating: false,
    result: null,
    showDetails: false
  })

  const refreshAndClose = () => {
    onGameUpdated?.()
    router.refresh()
  }

  const handleSuspendGame = async () => {
    if (!suspendReason.trim()) {
      toast.error("错误", { description: "请输入暂停原因" })
      return
    }
    setLoading(true)
    try {
      const response = await fetch("/api/admin/games", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: game.id,
          action: "suspend",
          reason: suspendReason,
        }),
      })
      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, "暂停游戏失败"))
      }
      toast.success("操作成功", { description: "游戏已暂停" })
      refreshAndClose()
    } catch (error) {
      toast.error("操作失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setLoading(false)
      setSuspendReason("")
    }
  }

  const handleUnsuspendGame = async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/admin/games", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: game.id,
          action: "unsuspend",
        }),
      })
      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, "恢复游戏失败"))
      }
      toast.success("操作成功", { description: "游戏已恢复" })
      refreshAndClose()
    } catch (error) {
      toast.error("操作失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setLoading(false)
    }
  }

  const handleHostGame = async () => {
    if (!hostReason.trim()) {
      toast.error("错误", { description: "请输入托管原因" })
      return
    }
    setLoading(true)
    try {
      const response = await fetch("/api/admin/games", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: game.id,
          action: "host",
          reason: hostReason,
          revokeTokens: revokeTokens,
        }),
      })
      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, "托管游戏失败"))
      }

      const result = await response.json()
      let successMessage = "游戏已托管"
      if (revokeTokens && result.details?.revoked_tokens_count > 0) {
        successMessage += `，已吊销 ${result.details.revoked_tokens_count} 个开发者Key`
      }

      toast.success("操作成功", { description: successMessage })
      refreshAndClose()
    } catch (error) {
      toast.error("操作失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setLoading(false)
      setHostReason("")
      setRevokeTokens(false)
    }
  }

  const handleUnhostGame = async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/admin/games", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: game.id,
          action: "unhost",
        }),
      })
      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, "取消托管游戏失败"))
      }
      toast.success("操作成功", { description: "游戏已取消托管" })
      refreshAndClose()
    } catch (error) {
      toast.error("操作失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setLoading(false)
    }
  }

  const handleEnableSteamAuth = async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/admin/games", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: game.id,
          action: "enable_steam_auth",
        }),
      })
      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, "启用Steam鉴权失败"))
      }
      toast.success("操作成功", { description: "已启用Steam鉴权" })
      refreshAndClose()
    } catch (error) {
      toast.error("操作失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setLoading(false)
    }
  }

  const handleDisableSteamAuth = async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/admin/games", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: game.id,
          action: "disable_steam_auth",
        }),
      })
      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, "禁用Steam鉴权失败"))
      }
      toast.success("操作成功", { description: "已禁用Steam鉴权" })
      refreshAndClose()
    } catch (error) {
      toast.error("操作失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setLoading(false)
    }
  }

  const handleUserSelected = (user: UserInfo) => {
    setSelectedUser(user)
    setShowTransferConfirm(true)
  }

  const handleTransferGame = async () => {
    if (!selectedUser) {
      toast.error("错误", { description: "请先选择目标用户" })
      return
    }

    setLoading(true)
    try {
      const response = await fetch("/api/admin/games/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: game.id,
          toUserId: selectedUser.id,
          reason: transferReason,
        }),
      })
      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, "转移游戏失败"))
      }
      toast.success("操作成功", { description: "游戏已转移" })
      setShowTransferConfirm(false)
      setSelectedUser(null)
      setTransferReason("")
      setOpen(false)
      refreshAndClose()
    } catch (error) {
      toast.error("操作失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteGame = async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/admin/games", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: game.id }),
      })
      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, "删除游戏失败"))
      }
      toast.success("操作成功", { description: "游戏已删除" })
      setOpen(false)
      refreshAndClose()
    } catch (error) {
      toast.error("操作失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setLoading(false)
    }
  }

  const handleSetDiscountRate = async () => {
    if (discountRate < 0.01 || discountRate > 10.0) {
      toast.error("错误", { description: "费率必须在0.01到10.00之间" })
      return
    }
    setLoading(true)
    try {
      const response = await fetch("/api/admin/games", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: game.id,
          action: "set_discount_rate",
          discountRate: discountRate,
        }),
      })
      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, "设置费率失败"))
      }

      const successMessage =
        discountRate === 1.0
          ? "费率已设置为标准费率"
          : discountRate < 1.0
            ? `费率已设置，用户享受${((1 - discountRate) * 100).toFixed(0)}%折扣`
            : `费率已设置为${discountRate.toFixed(1)}倍收费`

      toast.success("操作成功", { description: successMessage })
      refreshAndClose()
    } catch (error) {
      toast.error("操作失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setLoading(false)
    }
  }

  // 计算平均访问成本
  const handleCalculateAverageCost = async () => {
    setCostCalculation(prev => ({ ...prev, calculating: true }))
    try {
      const response = await fetch(`/api/admin/games/${game.id}/calculate-average-cost`, {
        method: "POST",
      })

      if (response.ok) {
        const result = await response.json()
        setCostCalculation({
          calculating: false,
          result: result,
          showDetails: true
        })
        toast.success("计算完成", { description: result.message })
      } else {
        const errorMsg = await getResponseErrorMessage(response, "计算平均成本失败")
        toast.error("计算失败", { description: errorMsg })
        setCostCalculation(prev => ({ ...prev, calculating: false }))
      }
    } catch (error) {
      console.error("Failed to calculate average cost:", error)
      toast.error("计算失败", { description: "计算平均成本失败" })
      setCostCalculation(prev => ({ ...prev, calculating: false }))
    }
  }

  // 格式化货币显示
  const formatCurrency = (amount: number) => {
    return `¥${amount.toFixed(6)}`
  }

  // 格式化日期
  const formatDateTime = (dateString: string | null) => {
    if (!dateString) return "无"
    return new Date(dateString).toLocaleString("zh-CN")
  }

  // 游戏状态信息
  const stats = [
    {
      title: "游戏状态",
      value: game.is_suspended ? "已暂停" : "正常",
      icon: game.is_suspended ? AlertTriangleIcon : Zap,
      description: game.is_suspended ? "服务已暂停" : "服务运行中",
    },
    {
      title: "托管状态",
      value: game.is_hosted ? "平台托管" : "用户自管",
      icon: game.is_hosted ? CloudIcon : Database,
      description: game.is_hosted ? "由平台管理" : "开发者管理",
    },
    {
      title: "折扣率",
      value: formatDiscountRate(game.discount_rate),
      icon: PercentIcon,
      description: "计费折扣率",
    },
    {
      title: "创建时间",
      value: new Date(game.created_at).toLocaleDateString("zh-CN"),
      icon: Clock,
      description: "游戏创建日期",
    },
  ]

  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          {children}
        </SheetTrigger>
        <SheetContent side="right" className="w-full sm:max-w-2xl lg:max-w-4xl overflow-y-auto">
          <SheetHeader className="pb-4 border-b">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-sky-600 rounded-lg flex items-center justify-center text-white font-bold">
                  {game.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <SheetTitle className="flex items-center space-x-2">
                    <span>{game.name}</span>
                    {game.is_suspended && (
                      <Badge variant="destructive" className="text-xs">
                        <BanIcon className="h-3 w-3 mr-1" />
                        已暂停
                      </Badge>
                    )}
                    {game.is_hosted && (
                      <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200">
                        <CloudIcon className="h-3 w-3 mr-1" />
                        托管
                      </Badge>
                    )}
                  </SheetTitle>
                  <SheetDescription className="flex items-center space-x-4 mt-1">
                    <span className="flex items-center">
                      <UserIcon className="h-3 w-3 mr-1" />
                      <UserDisplay userId={game.user_id} mode="inline" />
                    </span>
                    <span className="flex items-center">
                      <CalendarIcon className="h-3 w-3 mr-1" />
                      {new Date(game.created_at).toLocaleDateString("zh-CN")}
                    </span>
                  </SheetDescription>
                </div>
              </div>
              <EditGameDialog game={game}>
                <Button variant="outline" size="sm">
                  <SettingsIcon className="h-4 w-4 mr-2" />
                  编辑
                </Button>
              </EditGameDialog>
            </div>
          </SheetHeader>

          <div className="py-6 space-y-6">
            {/* Game ID and Info */}
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <div className="flex items-center space-x-2">
                <span className="text-muted-foreground">游戏ID:</span>
                <code className="bg-muted px-2 py-1 rounded text-xs font-mono">{game.id}</code>
                <CopyButton text={game.id} />
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-muted-foreground">费率:</span>
                <Badge variant={getDiscountBadgeVariant(game.discount_rate)}>
                  <PercentIcon className="h-3 w-3 mr-1" />
                  {formatDiscountRate(game.discount_rate)}
                </Badge>
              </div>
            </div>

            {/* Status Messages */}
            {game.is_suspended && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                <div className="flex items-center space-x-2 mb-2">
                  <AlertTriangleIcon className="h-5 w-5 text-red-600" />
                  <span className="font-medium text-red-800">游戏已暂停</span>
                </div>
                <div className="text-sm text-red-700 space-y-1">
                  <p>暂停时间: {game.suspended_at ? new Date(game.suspended_at).toLocaleString("zh-CN") : "未知"}</p>
                  <p>操作人员: {game.suspended_by ? <UserDisplay userId={game.suspended_by} mode="inline" /> : "未知"}</p>
                  {game.suspension_reason && <p>暂停原因: {game.suspension_reason}</p>}
                </div>
              </div>
            )}

            {game.is_hosted && (
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="flex items-center space-x-2 mb-2">
                  <CloudIcon className="h-5 w-5 text-blue-600" />
                  <span className="font-medium text-blue-800">游戏已托管</span>
                </div>
                <div className="text-sm text-blue-700 space-y-1">
                  <p>托管时间: {game.hosted_at ? new Date(game.hosted_at).toLocaleString("zh-CN") : "未知"}</p>
                  <p>操作人员: {game.hosted_by ? <UserDisplay userId={game.hosted_by} mode="inline" /> : "未知"}</p>
                  {game.hosting_reason && <p>托管原因: {game.hosting_reason}</p>}
                </div>
              </div>
            )}

            {/* Stats Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {stats.map((stat, index) => (
                <Card key={index} className="border shadow-sm">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">{stat.title}</p>
                        <p className="text-lg font-bold">{stat.value}</p>
                        <p className="text-xs text-muted-foreground">{stat.description}</p>
                      </div>
                      <div className="p-2 bg-blue-50 rounded-lg">
                        <stat.icon className="w-4 h-4 text-blue-600" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* API Endpoint */}
            <Card className="border shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">API端点</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center space-x-2 p-2 bg-muted rounded-lg">
                  <code className="flex-1 text-xs font-mono break-all">{proxyUrl}</code>
                  <CopyButton text={proxyUrl} />
                </div>
              </CardContent>
            </Card>

            {/* Admin Actions */}
            <Card className="border shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">管理操作</CardTitle>
                <CardDescription className="text-xs">管理员专用功能</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                  {/* 查看日志 */}
                  <Button
                    variant="outline"
                    size="sm"
                    className="justify-start"
                    onClick={() => {
                      setOpen(false)
                      router.push(`/new/admin?tab=logs&gameId=${game.id}`)
                    }}
                  >
                    <ScrollTextIcon className="h-4 w-4 mr-2" />
                    查看日志
                  </Button>

                  {/* 计算平均成本 */}
                  <Button
                    variant="outline"
                    size="sm"
                    className="justify-start"
                    onClick={handleCalculateAverageCost}
                    disabled={costCalculation.calculating}
                  >
                    <Calculator className="h-4 w-4 mr-2" />
                    {costCalculation.calculating ? "计算中..." : "计算成本"}
                  </Button>

                  {/* 暂停/恢复游戏 */}
                  {game.is_suspended ? (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" size="sm" className="justify-start text-green-600 hover:text-green-700">
                          <PlayIcon className="h-4 w-4 mr-2" />
                          恢复游戏
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>确认恢复游戏</AlertDialogTitle>
                          <AlertDialogDescription>
                            确定要恢复游戏 &quot;{game.name}&quot; 吗？恢复后用户将能够正常使用该游戏。
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>取消</AlertDialogCancel>
                          <AlertDialogAction onClick={handleUnsuspendGame} disabled={loading}>
                            {loading ? "恢复中..." : "确认恢复"}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  ) : (
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button variant="outline" size="sm" className="justify-start text-orange-600 hover:text-orange-700">
                          <BanIcon className="h-4 w-4 mr-2" />
                          暂停游戏
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>暂停游戏</DialogTitle>
                          <DialogDescription>
                            暂停游戏 &quot;{game.name}&quot;。暂停后用户将无法使用该游戏的API。
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div>
                            <label className="text-sm font-medium">暂停原因 *</label>
                            <Textarea
                              value={suspendReason}
                              onChange={(e) => setSuspendReason(e.target.value)}
                              placeholder="请输入暂停原因..."
                              className="mt-1"
                            />
                          </div>
                          <div className="flex justify-end space-x-2">
                            <Button variant="outline" onClick={() => setSuspendReason("")}>
                              取消
                            </Button>
                            <Button onClick={handleSuspendGame} disabled={loading || !suspendReason.trim()}>
                              {loading ? "暂停中..." : "确认暂停"}
                            </Button>
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>
                  )}

                  {/* 托管/取消托管 */}
                  {game.is_hosted ? (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" size="sm" className="justify-start text-blue-600 hover:text-blue-700">
                          <PlayIcon className="h-4 w-4 mr-2" />
                          取消托管
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>确认取消托管</AlertDialogTitle>
                          <AlertDialogDescription>
                            确定要取消托管游戏 &quot;{game.name}&quot; 吗？取消托管后，开发者将能够再次修改游戏和模型端点。
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>取消</AlertDialogCancel>
                          <AlertDialogAction onClick={handleUnhostGame} disabled={loading}>
                            {loading ? "取消托管中..." : "确认取消托管"}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  ) : (
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button variant="outline" size="sm" className="justify-start text-sky-600 hover:text-sky-700">
                          <CloudIcon className="h-4 w-4 mr-2" />
                          托管游戏
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>托管游戏</DialogTitle>
                          <DialogDescription>
                            托管游戏 &quot;{game.name}&quot;。托管后，开发者将无法修改游戏和模型端点。
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div>
                            <label className="text-sm font-medium">托管原因 *</label>
                            <Textarea
                              value={hostReason}
                              onChange={(e) => setHostReason(e.target.value)}
                              placeholder="请输入托管原因..."
                              className="mt-1"
                            />
                          </div>
                          <div className="flex items-center space-x-2">
                            <Checkbox
                              id="revokeTokens"
                              checked={revokeTokens}
                              onCheckedChange={(checked) => setRevokeTokens(checked as boolean)}
                            />
                            <label htmlFor="revokeTokens" className="text-sm font-medium">
                              同时吊销所有开发者Key
                            </label>
                          </div>
                          <div className="flex justify-end space-x-2">
                            <Button variant="outline" onClick={() => { setHostReason(""); setRevokeTokens(false) }}>
                              取消
                            </Button>
                            <Button onClick={handleHostGame} disabled={loading || !hostReason.trim()}>
                              {loading ? "托管中..." : "确认托管"}
                            </Button>
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>
                  )}

                  {/* Steam鉴权 */}
                  {game.enable_steam_auth ? (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" size="sm" className="justify-start text-orange-600 hover:text-orange-700">
                          <Shield className="h-4 w-4 mr-2" />
                          禁用Steam
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>确认禁用Steam鉴权</AlertDialogTitle>
                          <AlertDialogDescription>
                            确定要禁用游戏 &quot;{game.name}&quot; 的Steam鉴权吗？
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>取消</AlertDialogCancel>
                          <AlertDialogAction onClick={handleDisableSteamAuth} disabled={loading}>
                            {loading ? "禁用中..." : "确认禁用"}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  ) : (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" size="sm" className="justify-start text-green-600 hover:text-green-700">
                          <Shield className="h-4 w-4 mr-2" />
                          启用Steam
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>确认启用Steam鉴权</AlertDialogTitle>
                          <AlertDialogDescription>
                            确定要启用游戏 &quot;{game.name}&quot; 的Steam鉴权吗？
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>取消</AlertDialogCancel>
                          <AlertDialogAction onClick={handleEnableSteamAuth} disabled={loading}>
                            {loading ? "启用中..." : "确认启用"}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}

                  {/* 设置费率 */}
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button variant="outline" size="sm" className="justify-start text-green-600 hover:text-green-700">
                        <PercentIcon className="h-4 w-4 mr-2" />
                        设置费率
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>设置费率</DialogTitle>
                        <DialogDescription>为游戏 &quot;{game.name}&quot; 设置费率</DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4">
                        <div>
                          <label className="text-sm font-medium">费率倍数 (0.01-10.00)</label>
                          <Input
                            type="number"
                            min="0.01"
                            max="10.00"
                            step="0.01"
                            value={discountRate}
                            onChange={(e) => setDiscountRate(Number.parseFloat(e.target.value) || 1.0)}
                            className="mt-1"
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            当前: {formatDiscountRate(discountRate)}
                          </p>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <Button variant="outline" size="sm" onClick={() => setDiscountRate(0.5)}>50% 折扣</Button>
                          <Button variant="outline" size="sm" onClick={() => setDiscountRate(1.0)}>标准费率</Button>
                          <Button variant="outline" size="sm" onClick={() => setDiscountRate(2.0)}>2倍收费</Button>
                        </div>
                        <div className="flex justify-end space-x-2">
                          <Button variant="outline" onClick={() => setDiscountRate(game.discount_rate || 1.0)}>
                            重置
                          </Button>
                          <Button onClick={handleSetDiscountRate} disabled={loading}>
                            {loading ? "设置中..." : "确认设置"}
                          </Button>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>

                  {/* 转移游戏 */}
                  <UserSearchDialog
                    onUserSelected={handleUserSelected}
                    title="转移游戏"
                    description="选择要转移游戏的目标用户"
                  >
                    <Button variant="outline" size="sm" className="justify-start text-blue-600 hover:text-blue-700">
                      <UserCheckIcon className="h-4 w-4 mr-2" />
                      转移游戏
                    </Button>
                  </UserSearchDialog>

                  {/* 删除游戏 */}
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="outline" size="sm" className="justify-start text-red-600 hover:text-red-700">
                        <AlertTriangleIcon className="h-4 w-4 mr-2" />
                        删除游戏
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>确认删除游戏</AlertDialogTitle>
                        <AlertDialogDescription>
                          <div className="space-y-3">
                            <p>确定要删除游戏 &quot;{game.name}&quot; 吗？</p>
                            <div className="bg-red-50 border border-red-200 p-3 rounded-md">
                              <p className="text-red-800 font-medium">⚠️ 删除后果:</p>
                              <ul className="text-sm text-red-700 mt-1 space-y-1">
                                <li>• 游戏及其所有数据将被永久删除</li>
                                <li>• 所有相关的模型端点将被删除</li>
                                <li>• 所有相关的Token将失效</li>
                                <li>• 此操作不可撤销</li>
                              </ul>
                            </div>
                          </div>
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>取消</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={handleDeleteGame}
                          disabled={loading}
                          className="bg-red-600 hover:bg-red-700"
                        >
                          {loading ? "删除中..." : "确认删除"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </CardContent>
            </Card>

            {/* Available Models */}
            <div>
              <AvailableModelsList gameId={game.id} />
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* 转移确认对话框 */}
      <AlertDialog open={showTransferConfirm} onOpenChange={setShowTransferConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认转移游戏</AlertDialogTitle>
            <AlertDialogDescription>
              <div className="space-y-4">
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                  <h4 className="font-medium text-blue-800 mb-2">转移详情</h4>
                  <div className="text-sm text-blue-700 space-y-1">
                    <p><strong>游戏:</strong> {game.name}</p>
                    <p><strong>当前所有者:</strong> <UserDisplay userId={game.user_id} mode="inline" /></p>
                    <p><strong>转移到:</strong> {[selectedUser?.firstName, selectedUser?.lastName].filter(Boolean).join(' ') || '未知用户'} ({selectedUser?.email || selectedUser?.phoneNumber || '无联系方式'})</p>
                  </div>
                </div>
                <div className="bg-orange-50 border border-orange-200 p-3 rounded-md">
                  <p className="text-orange-800 font-medium">⚠️ 转移后果:</p>
                  <ul className="text-sm text-orange-700 mt-1 space-y-1">
                    <li>• 原用户将失去对该游戏的所有访问权限</li>
                    <li>• 新用户将获得游戏的完全控制权</li>
                    <li>• 此操作不可撤销</li>
                  </ul>
                </div>
                <div>
                  <label className="text-sm font-medium">转移原因</label>
                  <Textarea
                    value={transferReason}
                    onChange={(e) => setTransferReason(e.target.value)}
                    placeholder="请输入转移原因（可选）..."
                    className="mt-1"
                  />
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowTransferConfirm(false)}>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleTransferGame}
              disabled={loading}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {loading ? "转移中..." : "确认转移"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 成本计算结果对话框 */}
      <Dialog
        open={costCalculation.showDetails}
        onOpenChange={(open) => setCostCalculation(prev => ({ ...prev, showDetails: open }))}
      >
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center">
              <TrendingUp className="w-5 h-5 mr-2" />
              游戏访问成本分析报告
            </DialogTitle>
            <DialogDescription>
              基于Token使用量计算的实际平台成本（CNY）
            </DialogDescription>
          </DialogHeader>

          {costCalculation.result && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">总访问次数</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{costCalculation.result.totalRequests?.toLocaleString() || 0}</div>
                    <p className="text-xs text-muted-foreground mt-1">次API调用</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">总成本</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-red-600">
                      {formatCurrency(costCalculation.result.totalCostCny || 0)}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">人民币</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">平均每次成本</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-orange-600">
                      {formatCurrency(costCalculation.result.averageCostCny || 0)}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">人民币/次</p>
                  </CardContent>
                </Card>
              </div>

              {costCalculation.result.timeRange && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center">
                      <Clock className="w-4 h-4 mr-2" />
                      统计时间范围
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="font-medium text-muted-foreground">首次访问：</span>
                        <span className="ml-2">{formatDateTime(costCalculation.result.timeRange.firstRequest)}</span>
                      </div>
                      <div>
                        <span className="font-medium text-muted-foreground">最近访问：</span>
                        <span className="ml-2">{formatDateTime(costCalculation.result.timeRange.lastRequest)}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

