"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui"
import { toast } from "sonner"
import {
  Gift,
  Plus,
  Trash2,
  Loader2,
  Copy,
  Search,
  RefreshCw,
  Calendar,
  Users,
  CheckCircle,
  XCircle,
  Clock,
} from "lucide-react"
import { formatDbTimestamp } from "@/lib/date-utils"

interface GiftCode {
  id: string
  code: string
  credits: number
  maxUses: number
  currentUses: number
  expiresAt: string | null
  isActive: boolean
  createdAt: string
  createdBy: string
}

export function GiftCodeManagement() {
  const [giftCodes, setGiftCodes] = useState<GiftCode[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [newGiftCode, setNewGiftCode] = useState({
    credits: "",
    maxUses: "",
    expiresIn: "0", // 0 = 永不过期
  })

  useEffect(() => {
    loadGiftCodes()
  }, [])

  const loadGiftCodes = async () => {
    try {
      setLoading(true)
      const response = await fetch("/api/admin/gift-codes")
      if (response.ok) {
        const data = await response.json()
        setGiftCodes(data.giftCodes || [])
      } else {
        toast.error("加载失败", { description: "无法加载Gift Code列表" })
      }
    } catch (error) {
      console.error("Failed to load gift codes:", error)
      toast.error("加载失败", { description: "网络错误，请稍后重试" })
    } finally {
      setLoading(false)
    }
  }

  const createGiftCode = async () => {
    if (!newGiftCode.credits || !newGiftCode.maxUses) {
      toast.error("请填写完整信息", { description: "积分和使用次数不能为空" })
      return
    }

    setCreating(true)
    try {
      const response = await fetch("/api/admin/gift-codes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "create",
          credits: Number.parseFloat(newGiftCode.credits),
          maxUses: Number.parseInt(newGiftCode.maxUses),
          expiresIn: Number.parseInt(newGiftCode.expiresIn),
        }),
      })

      const data = await response.json()

      if (response.ok) {
        toast.success("创建成功", { description: `Gift Code: ${data.giftCode.code}` })
        setNewGiftCode({ credits: "", maxUses: "", expiresIn: "0" })
        loadGiftCodes()
      } else {
        toast.error("创建失败", { description: data.error || "请稍后重试" })
      }
    } catch (error) {
      console.error("Failed to create gift code:", error)
      toast.error("创建失败", { description: "网络错误，请稍后重试" })
    } finally {
      setCreating(false)
    }
  }

  const deleteGiftCode = async (id: string) => {
    try {
      const response = await fetch(`/api/admin/gift-codes`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id }),
      })

      if (response.ok) {
        toast.success("删除成功", { description: "Gift Code已删除" })
        loadGiftCodes()
      } else {
        const data = await response.json()
        toast.error("删除失败", { description: data.error || "请稍后重试" })
      }
    } catch (error) {
      console.error("Failed to delete gift code:", error)
      toast.error("删除失败", { description: "网络错误，请稍后重试" })
    }
  }

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    toast.success("已复制", { description: "Gift Code已复制到剪贴板" })
  }

  const formatDate = (dateString: string) => {
    return formatDbTimestamp(dateString, "zh-CN", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const isExpired = (expiresAt: string | null) => {
    if (!expiresAt) return false
    return new Date(expiresAt) < new Date()
  }

  const getStatusBadge = (giftCode: GiftCode) => {
    if (!giftCode.isActive) {
      return (
        <Badge variant="secondary" className="flex items-center space-x-1">
          <XCircle className="w-3 h-3" />
          <span>已停用</span>
        </Badge>
      )
    }
    if (isExpired(giftCode.expiresAt)) {
      return (
        <Badge variant="destructive" className="flex items-center space-x-1">
          <Clock className="w-3 h-3" />
          <span>已过期</span>
        </Badge>
      )
    }
    if (giftCode.currentUses >= giftCode.maxUses) {
      return (
        <Badge variant="destructive" className="flex items-center space-x-1">
          <Users className="w-3 h-3" />
          <span>已用完</span>
        </Badge>
      )
    }
    return (
      <Badge variant="default" className="flex items-center space-x-1 bg-green-100 text-green-800 border-green-200">
        <CheckCircle className="w-3 h-3" />
        <span>有效</span>
      </Badge>
    )
  }

  const filteredGiftCodes = giftCodes.filter(
    (giftCode) =>
      giftCode.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      giftCode.credits.toString().includes(searchTerm),
  )

  // 统计数据
  const stats = [
    {
      title: "总Gift Code",
      value: giftCodes.length.toString(),
      icon: Gift,
      description: "已创建总数",
    },
    {
      title: "有效Code",
      value: giftCodes
        .filter((gc) => gc.isActive && !isExpired(gc.expiresAt) && gc.currentUses < gc.maxUses)
        .length.toString(),
      icon: CheckCircle,
      description: "可使用",
    },
    {
      title: "已使用",
      value: giftCodes.reduce((sum, gc) => sum + gc.currentUses, 0).toString(),
      icon: Users,
      description: "总使用次数",
    },
    {
      title: "总积分",
      value: giftCodes.reduce((sum, gc) => sum + gc.credits * gc.currentUses, 0).toFixed(1),
      icon: Gift,
      description: "已发放积分",
    },
  ]

  return (
    <div className="space-y-6">
      {/* Stats Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat, index) => (
          <Card key={index} className="border-0 shadow-sm">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">{stat.title}</p>
                  <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                  <p className="text-xs text-gray-500 mt-1">{stat.description}</p>
                </div>
                <div className="p-2 bg-blue-50 rounded-lg">
                  <stat.icon className="w-5 h-5 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 创建新的Gift Code */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="border-b border-gray-100 bg-gray-50/50">
          <CardTitle className="flex items-center space-x-2">
            <Plus className="h-5 w-5" />
            <span>创建Gift Code</span>
          </CardTitle>
          <CardDescription>创建新的Gift Code供用户兑换积分</CardDescription>
        </CardHeader>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <Label htmlFor="credits">积分数量</Label>
              <Input
                id="credits"
                type="number"
                step="0.1"
                min="0.1"
                placeholder="1.0"
                value={newGiftCode.credits}
                onChange={(e) => setNewGiftCode({ ...newGiftCode, credits: e.target.value })}
                disabled={creating}
                className="border-gray-200 focus:border-blue-500 focus:ring-blue-500"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="maxUses">最大使用次数</Label>
              <Input
                id="maxUses"
                type="number"
                min="1"
                placeholder="1"
                value={newGiftCode.maxUses}
                onChange={(e) => setNewGiftCode({ ...newGiftCode, maxUses: e.target.value })}
                disabled={creating}
                className="border-gray-200 focus:border-blue-500 focus:ring-blue-500"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="expiresIn">有效期</Label>
              <Select
                value={newGiftCode.expiresIn}
                onValueChange={(value) => setNewGiftCode({ ...newGiftCode, expiresIn: value })}
                disabled={creating}
              >
                <SelectTrigger className="border-gray-200">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">永不过期</SelectItem>
                  <SelectItem value="1">1天</SelectItem>
                  <SelectItem value="7">7天</SelectItem>
                  <SelectItem value="30">30天</SelectItem>
                  <SelectItem value="90">90天</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button onClick={createGiftCode} disabled={creating} className="w-full mt-6">
            {creating ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                创建中...
              </>
            ) : (
              <>
                <Gift className="h-4 w-4 mr-2" />
                创建Gift Code
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Gift Code列表 */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="border-b border-gray-100 bg-gray-50/50">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <CardTitle>Gift Code列表</CardTitle>
              <CardDescription>管理已创建的Gift Code</CardDescription>
            </div>
            <div className="flex items-center space-x-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  placeholder="搜索Gift Code..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 w-64 border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={loadGiftCodes}
                disabled={loading}
                className="border-gray-200 bg-transparent"
              >
                <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                刷新
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="flex flex-col items-center space-y-4">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                <p className="text-sm text-gray-600">加载Gift Code中...</p>
              </div>
            </div>
          ) : filteredGiftCodes.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-12 h-12 mx-auto mb-4 bg-gray-100 rounded-full flex items-center justify-center">
                <Gift className="w-6 h-6 text-gray-400" />
              </div>
              <h3 className="text-sm font-medium text-gray-900 mb-1">
                {searchTerm ? "没有找到匹配的Gift Code" : "暂无Gift Code"}
              </h3>
              <p className="text-sm text-gray-500">{searchTerm ? "尝试调整搜索条件" : "创建第一个Gift Code开始"}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-gray-100 bg-gray-50/50">
                    <TableHead className="font-medium text-gray-700">Gift Code</TableHead>
                    <TableHead className="font-medium text-gray-700">积分</TableHead>
                    <TableHead className="font-medium text-gray-700">使用情况</TableHead>
                    <TableHead className="font-medium text-gray-700">状态</TableHead>
                    <TableHead className="font-medium text-gray-700">创建时间</TableHead>
                    <TableHead className="font-medium text-gray-700">过期时间</TableHead>
                    <TableHead className="font-medium text-gray-700 text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredGiftCodes.map((giftCode) => (
                    <TableRow key={giftCode.id} className="border-gray-100 hover:bg-gray-50/50">
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <code className="font-mono text-sm bg-gray-100 px-2 py-1 rounded border">
                            {giftCode.code}
                          </code>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => copyToClipboard(giftCode.code)}
                            className="h-6 w-6 p-0"
                          >
                            <Copy className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="font-medium">{giftCode.credits}</span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <span className="text-sm">
                            {giftCode.currentUses}/{giftCode.maxUses}
                          </span>
                          <div className="w-16 bg-gray-200 rounded-full h-2">
                            <div
                              className="bg-blue-600 h-2 rounded-full"
                              style={{
                                width: `${Math.min(100, (giftCode.currentUses / giftCode.maxUses) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{getStatusBadge(giftCode)}</TableCell>
                      <TableCell className="text-sm text-gray-600">
                        <div className="flex items-center space-x-1">
                          <Calendar className="w-3 h-3" />
                          <span>{formatDate(giftCode.createdAt)}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {giftCode.expiresAt ? (
                          <div className="flex items-center space-x-1">
                            <Clock className="w-3 h-3" />
                            <span>{formatDate(giftCode.expiresAt)}</span>
                          </div>
                        ) : (
                          <span className="text-gray-400">永不过期</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => deleteGiftCode(giftCode.id)}
                          className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                          <span className="sr-only">删除</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
