"use client"

import { useState } from "react"
import { Badge } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Card, CardContent, CardHeader } from "@playkit/ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@playkit/ui"
import {
  GamepadIcon,
  SettingsIcon,
  EditIcon,
  AlertTriangleIcon,
  CloudIcon,
  PercentIcon,
  ExternalLinkIcon,
  MoreVerticalIcon,
  CalendarIcon,
  HashIcon,
  TrashIcon,
} from "lucide-react"
import { EditGameDialog } from "@/components/edit-game-dialog"
import { DeleteGameDialog } from "@/components/delete-game-dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@playkit/ui"
import Link from "next/link"
import { cn } from "@playkit/ui"
import { formatDbTimestamp, formatDbDate } from "@/lib/date-utils"

interface Game {
  id: string
  name: string
  description?: string | null
  user_id: string
  created_by?: string | null
  created_at: string
  updated_at: string
  is_suspended: boolean
  suspended_by: string | null
  suspended_at: string | null
  suspension_reason: string | null
  is_hosted: boolean
  deleted_at: string | null
  discount_rate?: number
  // Organization permission flags
  canEdit?: boolean
  canDelete?: boolean
}

interface GamesListProps {
  games: Game[]
}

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
    return "标准"
  } else if (numRate < 1.0) {
    const discount = ((1 - numRate) * 100).toFixed(0)
    return `${discount}% 折扣`
  } else {
    const multiplier = numRate.toFixed(1)
    return `${multiplier}x`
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

export function GamesList({ games }: GamesListProps) {
  const [sortBy, setSortBy] = useState<"name" | "created_at" | "status">("created_at")
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc")

  const handleGameDeleted = () => {
    // Refresh the page to update the games list
    window.location.reload()
  }

  if (games.length === 0) {
    return (
      <div className="text-center py-16">
        <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <GamepadIcon className="h-10 w-10 text-gray-400" />
        </div>
        <h3 className="text-xl font-semibold text-gray-900 mb-3">还没有游戏</h3>
        <p className="text-gray-600 mb-8 max-w-md mx-auto">
          创建您的第一个游戏来开始使用 PlayKit.ai 服务。每个游戏可以配置多个模型端点和开发者Key。
        </p>
      </div>
    )
  }

  const getStatusBadge = (game: Game) => {
    if (game.is_suspended) {
      return (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="destructive" className="cursor-help">
                <AlertTriangleIcon className="h-3 w-3 mr-1" />
                已暂停
              </Badge>
            </TooltipTrigger>
            <TooltipContent>
              <div className="space-y-1">
                <p>游戏已被暂停</p>
                {game.suspension_reason && <p>原因: {game.suspension_reason}</p>}
                {game.suspended_at && <p>时间: {formatDbTimestamp(game.suspended_at, "zh-CN")}</p>}
              </div>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )
    }

    if (game.is_hosted) {
      return (
        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
          <CloudIcon className="h-3 w-3 mr-1" />
          平台托管
        </Badge>
      )
    }

    return (
      <Badge variant="secondary" className="bg-green-50 text-green-700 border-green-200">
        活跃
      </Badge>
    )
  }

  const sortedGames = [...games].sort((a, b) => {
    let aValue: any, bValue: any

    switch (sortBy) {
      case "name":
        aValue = a.name.toLowerCase()
        bValue = b.name.toLowerCase()
        break
      case "created_at":
        aValue = new Date(a.created_at).getTime()
        bValue = new Date(b.created_at).getTime()
        break
      case "status":
        aValue = a.is_suspended ? 2 : a.is_hosted ? 1 : 0
        bValue = b.is_suspended ? 2 : b.is_hosted ? 1 : 0
        break
      default:
        return 0
    }

    if (aValue < bValue) return sortOrder === "asc" ? -1 : 1
    if (aValue > bValue) return sortOrder === "asc" ? 1 : -1
    return 0
  })

  return (
    <div className="space-y-4">
      {/* Mobile View */}
      <div className="lg:hidden">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">游戏列表</h2>
          <p className="text-sm text-gray-600">{games.length} 个</p>
        </div>
        
        <div className="grid grid-cols-1 gap-4">
          {sortedGames.map((game) => (
            <Card key={game.id} className="hover:shadow-md transition-shadow duration-200">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
                      <span className="text-white font-semibold text-sm">{game.name.charAt(0).toUpperCase()}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-gray-900 truncate">{game.name}</h3>
                      <div className="flex items-center text-xs text-gray-500 mt-1">
                        <HashIcon className="h-3 w-3 mr-1" />
                        <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs">
                          {game.id.substring(0, 8)}...
                        </code>
                      </div>
                    </div>
                  </div>
                  {getStatusBadge(game)}
                </div>
                {game.description && (
                  <p className="text-sm text-gray-600 mt-2 line-clamp-2">
                    {game.description}
                  </p>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center text-gray-600">
                    <CalendarIcon className="h-4 w-4 mr-2" />
                    {formatDbDate(game.created_at, "zh-CN", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </div>
                </div>
                
                <div className="flex items-center justify-between pt-2 border-t border-gray-200">
                  <Link href={`/dashboard/games/${game.id}`}>
                    <Button variant="outline" size="sm" className="flex-1 mr-2">
                      <SettingsIcon className="h-4 w-4 mr-2" />
                      管理游戏
                    </Button>
                  </Link>
                  
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm" className="px-2">
                        <MoreVerticalIcon className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link href={`/dashboard/games/${game.id}`}>
                          <ExternalLinkIcon className="h-4 w-4 mr-2" />
                          查看详情
                        </Link>
                      </DropdownMenuItem>
                      {game.canEdit !== false && (
                        <EditGameDialog game={game} isHosted={game.is_hosted}>
                          <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                            <EditIcon className="h-4 w-4 mr-2" />
                            修改名称
                          </DropdownMenuItem>
                        </EditGameDialog>
                      )}
                      {game.canEdit === false && (
                        <DropdownMenuItem disabled className="text-gray-400">
                          <EditIcon className="h-4 w-4 mr-2" />
                          修改名称
                        </DropdownMenuItem>
                      )}
                      {game.canDelete !== false && (
                        <DeleteGameDialog game={game} onDeleted={handleGameDeleted}>
                          <DropdownMenuItem
                            onSelect={(e) => e.preventDefault()}
                            className="text-red-600 hover:text-red-700 focus:text-red-700"
                          >
                            <TrashIcon className="h-4 w-4 mr-2" />
                            删除游戏
                          </DropdownMenuItem>
                        </DeleteGameDialog>
                      )}
                      {game.canDelete === false && (
                        <DropdownMenuItem disabled className="text-gray-400">
                          <TrashIcon className="h-4 w-4 mr-2" />
                          删除游戏
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Desktop View */}
      <div className="hidden lg:block">
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">游戏列表</h2>
            <p className="text-sm text-gray-600">共 {games.length} 个游戏</p>
          </div>
        </div>

        <div className="overflow-hidden">
          <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent border-gray-200">
              <TableHead className="font-semibold text-gray-900">游戏信息</TableHead>
              <TableHead className="font-semibold text-gray-900">状态</TableHead>
              <TableHead className="font-semibold text-gray-900">创建时间</TableHead>
              <TableHead className="font-semibold text-gray-900 text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedGames.map((game) => (
              <TableRow key={game.id} className="hover:bg-gray-50/50 border-gray-200">
                <TableCell className="py-4">
                  <div className="flex items-center space-x-4">
                    <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
                      <span className="text-white font-semibold text-sm">{game.name.charAt(0).toUpperCase()}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center space-x-2">
                        <h3 className="font-semibold text-gray-900 truncate">{game.name}</h3>
                      </div>
                      {game.description && (
                        <p className="text-sm text-gray-600 truncate mt-1">
                          {game.description}
                        </p>
                      )}
                      <div className="flex items-center space-x-2 mt-1">
                        <div className="flex items-center text-xs text-gray-500">
                          <HashIcon className="h-3 w-3 mr-1" />
                          <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs">
                            {game.id.substring(0, 8)}...
                          </code>
                        </div>
                      </div>
                    </div>
                  </div>
                </TableCell>

                <TableCell className="py-4">{getStatusBadge(game)}</TableCell>



                <TableCell className="py-4">
                  <div className="flex items-center text-sm text-gray-600">
                    <CalendarIcon className="h-4 w-4 mr-2" />
                    {formatDbDate(game.created_at, "zh-CN", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </div>
                </TableCell>

                <TableCell className="py-4 text-right">
                  <div className="flex items-center justify-end space-x-2">
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button variant="outline" size="sm" asChild>
                            <Link href={`/dashboard/games/${game.id}`}>
                              <SettingsIcon className="h-4 w-4" />
                            </Link>
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p>管理游戏</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm">
                          <MoreVerticalIcon className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/dashboard/games/${game.id}`}>
                            <ExternalLinkIcon className="h-4 w-4 mr-2" />
                            查看详情
                          </Link>
                        </DropdownMenuItem>
                        {game.canEdit !== false && (
                          <EditGameDialog game={game} isHosted={game.is_hosted}>
                            <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                              <EditIcon className="h-4 w-4 mr-2" />
                              修改名称
                            </DropdownMenuItem>
                          </EditGameDialog>
                        )}
                        {game.canEdit === false && (
                          <DropdownMenuItem disabled className="text-gray-400">
                            <EditIcon className="h-4 w-4 mr-2" />
                            修改名称
                          </DropdownMenuItem>
                        )}
                        {game.canDelete !== false && (
                          <DeleteGameDialog game={game} onDeleted={handleGameDeleted}>
                            <DropdownMenuItem
                              onSelect={(e) => e.preventDefault()}
                              className="text-red-600 hover:text-red-700 focus:text-red-700"
                            >
                              <TrashIcon className="h-4 w-4 mr-2" />
                              删除游戏
                            </DropdownMenuItem>
                          </DeleteGameDialog>
                        )}
                        {game.canDelete === false && (
                          <DropdownMenuItem disabled className="text-gray-400">
                            <TrashIcon className="h-4 w-4 mr-2" />
                            删除游戏
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}
