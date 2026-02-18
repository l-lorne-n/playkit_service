"use client"

import { useState, useEffect } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { LayoutWrapper, LayoutItem } from "@playkit/ui"
import { MultiStageButton } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui"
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
import { Search, Trash2, Eye, AlertTriangle } from "lucide-react"
import { toast } from "sonner"
import { AdminGameDetailSheet } from "@/components/admin/admin-game-detail-sheet"
import { Avatar, AvatarFallback, AvatarImage } from "@playkit/ui"
import type { Roles } from "@playkit/auth"
import { LoadingSpinner } from "@playkit/ui"
import { formatDbTimestamp } from "@/lib/date-utils"

interface Game {
  id: string
  name: string
  user_id: string
  created_at: string
  updated_at: string
  deleted_at: string | null
}

interface UserInfo {
  id: string
  email: string | null
  first_name: string | null
  last_name: string | null
  image_url: string | null
  phone_number: string | null
}

interface GamesListProps {
  userRole: Roles
}

export function GamesList({ userRole }: GamesListProps) {
  const [games, setGames] = useState<Game[]>([])
  const [users, setUsers] = useState<Record<string, UserInfo>>({})
  const [loading, setLoading] = useState(true)
  const [usersLoading, setUsersLoading] = useState(false)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [deletingGameId, setDeletingGameId] = useState<string | null>(null)

  // 权限检查
  const canDelete = userRole === "administrator" || userRole === "creator"

  // 批量获取用户信息
  const fetchUsersInfo = async (userIds: string[]) => {
    if (userIds.length === 0) return

    setUsersLoading(true)
    try {
      const response = await fetch("/api/admin/users/batch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ userIds }),
      })

      if (!response.ok) {
        throw new Error("获取用户信息失败")
      }

      const data = await response.json()
      setUsers(data.users)
    } catch (error) {
      console.error("Failed to fetch user info:", error)
      toast.error("获取用户信息失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setUsersLoading(false)
    }
  }

  // 本地用户信息显示函数
  const renderUserInfo = (game: Game) => {
    const userInfo = users[game.user_id]
    
    if (usersLoading && !userInfo) {
      return (
        <div className="flex items-center space-x-2">
          <div className="h-8 w-8 rounded-full bg-gray-200 animate-pulse"></div>
          <div className="space-y-1">
            <div className="h-4 w-24 bg-gray-200 animate-pulse rounded"></div>
          </div>
        </div>
      )
    }

    const getDisplayName = () => {
      if (userInfo) {
        if (userInfo.first_name && userInfo.last_name) {
          return `${userInfo.first_name} ${userInfo.last_name}`
        }
        if (userInfo.first_name) {
          return userInfo.first_name
        }
        if (userInfo.email) {
          return userInfo.email
        }
        if (userInfo.phone_number) {
          return userInfo.phone_number
        }
      }
      return game.user_id
    }

    const getFallback = () => {
      if (userInfo) {
        if (userInfo.first_name && userInfo.first_name.length > 0) {
          return userInfo.first_name[0].toUpperCase()
        }
        if (userInfo.email && userInfo.email.length > 0) {
          return userInfo.email[0].toUpperCase()
        }
      }
      return "?"
    }

    return (
      <div className="flex items-center space-x-2">
        <Avatar className="h-8 w-8">
          <AvatarImage src={userInfo?.image_url || ""} />
          <AvatarFallback className="text-xs">{getFallback()}</AvatarFallback>
        </Avatar>
        <div className="flex flex-col">
          <span className="text-sm font-medium">{getDisplayName()}</span>
          {userInfo?.email && userInfo.email !== getDisplayName() && (
            <span className="text-xs text-gray-500">{userInfo.email}</span>
          )}
        </div>
      </div>
    )
  }

  const fetchGames = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "20",
        search: search,
      })
      console.log(`[GAMES] Fetching with params:`, Object.fromEntries(params))
      const response = await fetch(`/api/admin/games?${params}`)
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || "获取游戏列表失败")
      }
      const data = await response.json()
      console.log(`[GAMES] Received data:`, data)
      if (data && typeof data === "object") {
        const gamesList = Array.isArray(data.games) ? data.games : []
        setGames(gamesList)
        setTotal(typeof data.total === "number" ? data.total : 0)

        // 提取唯一的用户ID并批量获取用户信息
        const uniqueUserIds = [...new Set(gamesList.map((game: Game) => game.user_id))] as string[]
        if (uniqueUserIds.length > 0) {
          fetchUsersInfo(uniqueUserIds)
        }
      } else {
        setGames([])
        setTotal(0)
      }
    } catch (error) {
      console.error("Failed to fetch games:", error)
      toast.error("获取失败", { description: error instanceof Error ? error.message : "未知错误" })
      setGames([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteGame = async (gameId: string) => {
    setDeletingGameId(gameId)
    try {
      const response = await fetch("/api/admin/games", {
  method: "DELETE",
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    gameId: gameId,
  }),
})
      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "删除游戏失败")
      }
      toast.success("删除成功", { description: "游戏已成功删除" })
      fetchGames()
    } catch (error) {
      toast.error("删除失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setDeletingGameId(null)
    }
  }

  const filteredGames = games.filter(
    (game) =>
      game.name.toLowerCase().includes(search.toLowerCase()) ||
      game.user_id.toLowerCase().includes(search.toLowerCase()),
  )

  useEffect(() => {
    fetchGames()
  }, [page, search])

  const handleSearchChange = (value: string) => {
    setSearch(value)
    setPage(1)
  }

  if (loading) {
    return (
      <LayoutWrapper>
        <Card>
          <CardContent className="text-center py-12">
            <LoadingSpinner text="加载中..." />
          </CardContent>
        </Card>
      </LayoutWrapper>
    )
  }

  return (
    <LayoutWrapper>
      <Card>
        <LayoutItem>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>游戏管理</CardTitle>
                <CardDescription>管理所有用户的游戏项目</CardDescription>
          </div>
          <div className="flex items-center space-x-2">
            <div className="relative">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="搜索游戏名称或用户ID..."
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="pl-8 w-64"
              />
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {filteredGames.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-600">没有找到游戏</p>
          </div>
        ) : (
          <div className="space-y-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>游戏名称</TableHead>
                  <TableHead>用户</TableHead>
                  <TableHead>创建时间</TableHead>
                  <TableHead>更新时间</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredGames.map((game) => (
                  <TableRow key={game.id}>
                    <TableCell className="font-medium">{game.name}</TableCell>
                    <TableCell>
                      {renderUserInfo(game)}
                    </TableCell>
                    <TableCell>{formatDbTimestamp(game.created_at, "zh-CN")}</TableCell>
                    <TableCell>{formatDbTimestamp(game.updated_at, "zh-CN")}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end space-x-2">
                        <AdminGameDetailSheet game={game} onGameUpdated={fetchGames}>
                          <Button variant="outline" size="sm">
                            <Eye className="h-4 w-4 mr-2" />
                            查看
                          </Button>
                        </AdminGameDetailSheet>
                        {canDelete && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                删除
                              </Button>
                            </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <div className="flex items-center space-x-2">
                                <AlertTriangle className="h-5 w-5 text-red-600" />
                                <AlertDialogTitle>确认删除游戏</AlertDialogTitle>
                              </div>
                              <AlertDialogDescription asChild>
                                <div className="space-y-3">
                                  <div className="bg-gray-50 p-3 rounded-md">
                                    <p className="font-medium">游戏信息:</p>
                                    <p className="text-sm text-gray-600">名称: {game.name}</p>
                                    <p className="text-sm text-gray-600">ID: {game.id}</p>
                                    <p className="text-sm text-gray-600">
                                      所有者: {users[game.user_id] ? 
                                        `${users[game.user_id].first_name || ''} ${users[game.user_id].last_name || ''}`.trim() || 
                                        users[game.user_id].email || 
                                        game.user_id : 
                                        game.user_id}
                                    </p>
                                    <p className="text-sm text-gray-600">
                                      创建时间: {formatDbTimestamp(game.created_at, "zh-CN")}
                                    </p>
                                  </div>
                                  <div className="bg-red-50 border border-red-200 p-3 rounded-md">
                                    <p className="text-red-800 font-medium">⚠️ 删除后果:</p>
                                    <ul className="text-sm text-red-700 mt-1 space-y-1">
                                      <li>• 游戏及所有数据将被永久删除</li>
                                      <li>• 所有相关的模型端点将被删除</li>
                                      <li>• 所有相关的Token将失效</li>
                                      <li>• 所有相关的日志记录将被删除</li>
                                      <li>• 此操作不可恢复</li>
                                    </ul>
                                  </div>
                                </div>
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>取消</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDeleteGame(game.id)}
                                disabled={deletingGameId === game.id}
                                className="bg-red-600 hover:bg-red-700"
                              >
                                {deletingGameId === game.id ? "删除中..." : "确认删除"}
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {/* 分页控制 */}
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-600">
                共 {total} 个游戏，第 {page} 页
              </p>
              <div className="flex items-center space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page === 1}
                >
                  上一页
                </Button>
                <Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={games.length < 20}>
                  下一页
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
        </LayoutItem>
      </Card>
    </LayoutWrapper>
  )
}
