"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Checkbox } from "@playkit/ui"
import { ScrollArea } from "@playkit/ui"
import { Search, Loader2, Gamepad2, Users, Calendar } from "lucide-react"
import { toast } from "sonner"
import { motion } from "framer-motion"
import { formatDbDate } from "@/lib/date-utils"

interface Game {
  id: string
  name: string
  user_id: string
  created_at: string
  is_suspended: boolean
  is_hosted: boolean
  endpoint_count?: number
}

interface GameSearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onGamesSelected: (games: Game[]) => void
  title?: string
  description?: string
  multiSelect?: boolean
  showStats?: boolean
  excludeGames?: string[] // 排除特定游戏
  apiEndpoint?: string // 自定义API端点
  isProcessing?: boolean // 是否正在处理中
  templateId?: string // 平台模板ID，用于检查游戏是否已有基于此模板的端点
}

export function GameSearchDialog({
  open,
  onOpenChange,
  onGamesSelected,
  title = "选择游戏",
  description = "搜索并选择要操作的游戏",
  multiSelect = true,
  showStats = true,
  excludeGames = [],
  apiEndpoint = "/api/admin/games",
  isProcessing = false,
  templateId
}: GameSearchDialogProps) {
  const [games, setGames] = useState<Game[]>([])
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedGames, setSelectedGames] = useState<string[]>([])
  const [currentPage, setCurrentPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const [gamesWithTemplate, setGamesWithTemplate] = useState<Set<string>>(new Set())

  // 检查游戏是否已有基于该模板的端点
  const checkGamesWithTemplate = async (gameIds: string[]) => {
    if (!templateId || gameIds.length === 0) return

    try {
      const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL || 'https://admin.playkit.ai'
      const response = await fetch(`${adminUrl}/api/admin/platform-models/${templateId}/games-with-endpoints`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ gameIds }),
      })

      if (response.ok) {
        const data = await response.json()
        setGamesWithTemplate(new Set(data.gameIds || []))
      }
    } catch (error) {
      console.error("Failed to check games with template:", error)
    }
  }

  // 搜索游戏
  const searchGames = async (query: string = "", page: number = 1, append: boolean = false) => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        search: query,
        page: page.toString(),
        limit: "20"
      })

      const response = await fetch(`${apiEndpoint}?${params}`)
      if (!response.ok) {
        throw new Error("Failed to fetch games")
      }

      const data = await response.json()
      
      // 处理不同的API响应格式
      const gamesList = apiEndpoint.includes('/admin/') ? data.games : data.games || data
      
      // 过滤掉被排除的游戏
      const filteredGames = gamesList.filter((game: Game) => !excludeGames.includes(game.id))
      
      if (append) {
        setGames(prev => [...prev, ...filteredGames])
      } else {
        setGames(filteredGames)
      }
      
      // 检查哪些游戏已有基于该模板的端点
      const gameIds = filteredGames.map((game: Game) => game.id)
      await checkGamesWithTemplate(gameIds)
      
      setHasMore(data.hasMore)
    } catch (error) {
      console.error("Failed to search games:", error)
      toast.error("搜索游戏失败")
    } finally {
      setLoading(false)
    }
  }

  // 初始化和搜索
  useEffect(() => {
    if (open) {
      setSelectedGames([])
      setCurrentPage(1)
      searchGames(searchQuery)
    }
  }, [open])

  // 搜索防抖
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (open) {
        setCurrentPage(1)
        searchGames(searchQuery)
      }
    }, 300)

    return () => clearTimeout(timeoutId)
  }, [searchQuery, open])

  // 处理游戏选择
  const handleGameSelect = (gameId: string) => {
    // 检查游戏是否被托管（托管游戏不能选择）
    const game = games.find(g => g.id === gameId)
    if (game?.is_hosted) {
      toast.error("托管游戏无法添加AI模型")
      return
    }

    // 检查游戏是否已有基于该模板的端点
    if (gamesWithTemplate.has(gameId)) {
      toast.error("该游戏已添加基于此模板的AI模型")
      return
    }

    if (multiSelect) {
      setSelectedGames(prev => {
        if (prev.includes(gameId)) {
          return prev.filter(id => id !== gameId)
        } else {
          return [...prev, gameId]
        }
      })
    } else {
      setSelectedGames([gameId])
    }
  }

  // 加载更多
  const loadMore = () => {
    if (!loading && hasMore) {
      const nextPage = currentPage + 1
      setCurrentPage(nextPage)
      searchGames(searchQuery, nextPage, true)
    }
  }

  // 确认选择
  const handleConfirm = () => {
    const selected = games.filter(game => selectedGames.includes(game.id))
    onGamesSelected(selected)
    onOpenChange(false)
  }

  // 格式化时间 (使用统一的日期工具函数，正确处理时区)
  const formatDate = (dateString: string) => {
    return formatDbDate(dateString, "zh-CN")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          style={{ backdropFilter: 'blur(10px)' }}
          className="flex flex-col h-full"
        >
          <DialogHeader>
            <DialogTitle className="flex items-center">
              <Gamepad2 className="w-5 h-5 mr-2" />
              {title}
            </DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col flex-1 min-h-0">
          {/* 搜索框 */}
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="搜索游戏名称..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>

          {/* 选择统计 */}
          {multiSelect && selectedGames.length > 0 && (
            <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-700">
                已选择 <span className="font-semibold">{selectedGames.length}</span> 个游戏
              </p>
            </div>
          )}

          {/* 游戏列表 */}
          <ScrollArea className="flex-1 border rounded-lg h-[400px]">
            <div className="p-4">
              {loading && games.length === 0 ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin mr-2" />
                  <span>搜索中...</span>
                </div>
              ) : games.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <Gamepad2 className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>没有找到相关游戏</p>
                  <p className="text-sm">请尝试其他搜索条件</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {games.map((game) => {
                    const isHosted = game.is_hosted
                    const hasTemplate = gamesWithTemplate.has(game.id)
                    const isSelected = selectedGames.includes(game.id)
                    const isDisabled = isHosted || hasTemplate
                    
                    return (
                      <div
                        key={game.id}
                        className={`
                          border rounded-lg p-4 transition-all
                          ${isDisabled 
                            ? "border-gray-200 bg-gray-50 opacity-60 cursor-not-allowed" 
                            : isSelected
                              ? "border-blue-500 bg-blue-50 cursor-pointer"
                              : "border-gray-200 hover:border-gray-300 hover:bg-gray-50 cursor-pointer"
                          }
                        `}
                        onClick={() => !isDisabled && handleGameSelect(game.id)}
                      >
                      <div className="flex items-start justify-between">
                        <div className="flex items-start space-x-3">
                          {multiSelect && (
                            <Checkbox
                              checked={selectedGames.includes(game.id)}
                              onChange={() => handleGameSelect(game.id)}
                              disabled={isDisabled}
                              className="mt-1"
                            />
                          )}
                          <div className="flex-1">
                            <div className="flex items-center space-x-2 mb-2">
                              <h3 className="font-medium text-gray-900">{game.name}</h3>
                              {game.is_suspended && (
                                <Badge variant="destructive" className="text-xs">已暂停</Badge>
                              )}
                              {game.is_hosted && (
                                <Badge variant="secondary" className="text-xs bg-orange-100 text-orange-800">
                                  平台托管 (不可编辑)
                                </Badge>
                              )}
                              {hasTemplate && (
                                <Badge variant="secondary" className="text-xs bg-sky-100 text-sky-800">
                                  已添加此模型
                                </Badge>
                              )}
                            </div>
                            
                            <div className="flex items-center space-x-4 text-sm text-gray-500">
                              <div className="flex items-center">
                                <Users className="w-4 h-4 mr-1" />
                                游戏ID: {game.id.slice(0, 8)}...
                              </div>
                              <div className="flex items-center">
                                <Calendar className="w-4 h-4 mr-1" />
                                创建于: {formatDate(game.created_at)}
                              </div>
                              {showStats && game.endpoint_count !== undefined && (
                                <div className="flex items-center">
                                  <Gamepad2 className="w-4 h-4 mr-1" />
                                  端点数: {game.endpoint_count}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                        </div>
                      </div>
                    )
                  })}

                  {/* 加载更多按钮 */}
                  {hasMore && (
                    <div className="text-center pt-4">
                      <Button
                        variant="outline"
                        onClick={loadMore}
                        disabled={loading}
                        className="w-full"
                      >
                        {loading ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            加载中...
                          </>
                        ) : (
                          "加载更多"
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </ScrollArea>

          {/* 操作按钮 */}
          <div className="flex justify-end space-x-2 mt-4 pt-4 border-t">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button
              onClick={handleConfirm}
              disabled={selectedGames.length === 0 || isProcessing}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  添加中...
                </>
              ) : (
                <>确认选择 {selectedGames.length > 0 && `(${selectedGames.length})`}</>
              )}
            </Button>
          </div>
          </div>
        </motion.div>
      </DialogContent>
    </Dialog>
  )
}