"use client"

import { useState, useEffect, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Avatar, AvatarFallback, AvatarImage } from "@playkit/ui"
import { Separator } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { ScrollArea } from "@playkit/ui"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@playkit/ui"
import {
  Shield,
  Mail,
  Phone,
  CheckCircle,
  XCircle,
  UserX,
  Settings,
  Wallet,
  AlertTriangle,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Activity,
  History,
  ChevronLeft,
  ArrowUpCircle,
  ArrowDownCircle,
  Gift,
  RefreshCw,
  Ban,
  UserCheck,
  Gamepad2,
  Lock,
  Unlock,
  Calendar,
  Building2,
  ExternalLink
} from "lucide-react"
import { toast } from "sonner"
import { InlineSpinner } from "@playkit/ui"
import { getRoleIcon, getRoleColor, getRoleLabel } from "@/utils/role-helpers"
import type { Roles } from "@playkit/auth"
import { formatDbTimestamp, formatDbDate } from "@/lib/date-utils"
import { getResponseErrorMessage } from "@/lib/api-error-utils"

interface UserData {
  id: string
  email: string | null
  phoneNumber: string | null
  firstName: string | null
  lastName: string | null
  fullName: string
  imageUrl?: string
  role: Roles
  createdAt: number
  lastSignInAt: number | null
  emailVerified: boolean
  banned?: boolean
}

interface WalletData {
  id: string
  userId: string
  balanceUsd: number
  totalRechargedUsd: number
  totalConsumedUsd: number
  isActive: boolean
  migratedFromDeveloperCny: number | null
  migratedFromPlayerCredits: number | null
  createdAt: string
  updatedAt: string
}

interface BalanceBreakdown {
  totalBalance: number
  generalBalance: number
  totalExclusive: number
  exclusiveBalances: Array<{
    gameId: string
    gameName: string
    balance: number
  }>
}

interface GameBonusData {
  id: string
  gameId: string
  gameName: string
  walletType: 'unified' | 'channel'
  welcomeBonus: {
    grantedAt: string
    amountUsd: number
  } | null
  dailyBonus: {
    lastGrantedAt: string
    amountUsd: number
  } | null
  createdAt: string
  updatedAt: string
}

interface TransactionData {
  id: string
  type: string
  amountUsd: number
  balanceBeforeUsd: number
  balanceAfterUsd: number
  description: string | null
  modelName: string | null
  provider: string | null
  gameId: string | null
  paymentMethod: string | null
  createdAt: string
}

// 用户所属组织数据
interface UserOrganizationData {
  personalWorkspace: {
    ownerId: string
    walletBalance: number
    maxOverdraft: number
    gamesCount: number
  }
  organizations: Array<{
    id: string
    name: string
    slug: string | null
    imageUrl: string | null
    role: string
    walletBalance: number
    maxOverdraft: number
    gamesCount: number
    membersCount: number
  }>
}

interface UserManagementModalProps {
  user: UserData | null
  open: boolean
  onOpenChange: (open: boolean) => void
  currentUserRole: Roles
  onUserUpdated: () => void
  onNavigateToOrganization?: (orgId: string) => void
}

export function UserManagementModal({
  user,
  open,
  onOpenChange,
  currentUserRole,
  onUserUpdated,
  onNavigateToOrganization
}: UserManagementModalProps) {
  const [loading, setLoading] = useState(false)
  const [selectedRole, setSelectedRole] = useState<Roles | "">("")
  const [showRoleConfirm, setShowRoleConfirm] = useState(false)
  const [showBanConfirm, setShowBanConfirm] = useState(false)
  
  // 统一钱包状态
  const [wallet, setWallet] = useState<WalletData | null>(null)
  const [walletLoading, setWalletLoading] = useState(false)
  const [balanceAmount, setBalanceAmount] = useState("")
  const [balanceOperation, setBalanceOperation] = useState<"add" | "subtract">("add")
  const [showBalanceConfirm, setShowBalanceConfirm] = useState(false)
  const [showWalletStatusConfirm, setShowWalletStatusConfirm] = useState(false)

  // 交易记录状态
  const [showTransactions, setShowTransactions] = useState(false)
  const [transactions, setTransactions] = useState<TransactionData[]>([])
  const [transactionsLoading, setTransactionsLoading] = useState(false)

  // 余额明细状态
  const [balanceBreakdown, setBalanceBreakdown] = useState<BalanceBreakdown | null>(null)

  // 游戏赠金状态
  const [gameBonuses, setGameBonuses] = useState<GameBonusData[]>([])
  const [bonusesLoading, setBonusesLoading] = useState(false)

  // 用户组织状态
  const [userOrgs, setUserOrgs] = useState<UserOrganizationData | null>(null)
  const [orgsLoading, setOrgsLoading] = useState(false)

  // 获取用户钱包信息（包含余额明细）
  const fetchWallet = useCallback(async () => {
    if (!user) return

    setWalletLoading(true)
    try {
      const response = await fetch(`/api/admin/wallet/${user.id}?includeBreakdown=true`)
      if (response.ok) {
        const data = await response.json()
        setWallet(data.wallet)
        setBalanceBreakdown(data.balanceBreakdown)
      } else {
        console.error('Failed to fetch wallet')
      }
    } catch (error) {
      console.error('Error fetching wallet:', error)
    } finally {
      setWalletLoading(false)
    }
  }, [user])

  // 获取用户游戏赠金信息
  const fetchBonuses = useCallback(async () => {
    if (!user) return

    setBonusesLoading(true)
    try {
      const response = await fetch(`/api/admin/users/bonuses/${user.id}`)
      if (response.ok) {
        const data = await response.json()
        setGameBonuses(data.bonuses || [])
      } else {
        console.error('Failed to fetch bonuses')
      }
    } catch (error) {
      console.error('Error fetching bonuses:', error)
    } finally {
      setBonusesLoading(false)
    }
  }, [user])

  // 获取用户所属组织信息
  const fetchOrganizations = useCallback(async () => {
    if (!user) return

    setOrgsLoading(true)
    try {
      const response = await fetch(`/api/admin/users/${user.id}/organizations`)
      if (response.ok) {
        const data = await response.json()
        setUserOrgs(data)
      } else {
        console.error('Failed to fetch organizations')
      }
    } catch (error) {
      console.error('Error fetching organizations:', error)
    } finally {
      setOrgsLoading(false)
    }
  }, [user])

  // 获取交易记录
  const fetchTransactions = useCallback(async () => {
    if (!user) return
    
    setTransactionsLoading(true)
    try {
      const response = await fetch(`/api/admin/wallet/${user.id}/transactions?limit=50`)
      if (response.ok) {
        const data = await response.json()
        setTransactions(data.transactions)
      } else {
        console.error('Failed to fetch transactions')
      }
    } catch (error) {
      console.error('Error fetching transactions:', error)
    } finally {
      setTransactionsLoading(false)
    }
  }, [user])

  // 当modal打开时获取钱包、赠金和组织信息，关闭时重置状态
  useEffect(() => {
    if (open && user) {
      fetchWallet()
      fetchBonuses()
      fetchOrganizations()
    } else if (!open) {
      // Modal关闭时重置所有状态
      setWallet(null)
      setWalletLoading(false)
      setBalanceBreakdown(null)
      setBalanceAmount("")
      setBalanceOperation("add")
      setShowBalanceConfirm(false)
      setShowWalletStatusConfirm(false)
      setSelectedRole("")
      setShowTransactions(false)
      setTransactions([])
      setGameBonuses([])
      setBonusesLoading(false)
      setUserOrgs(null)
      setOrgsLoading(false)
    }
  }, [open, user, fetchWallet, fetchBonuses, fetchOrganizations])

  // 当切换到交易记录视图时加载数据
  useEffect(() => {
    if (showTransactions && transactions.length === 0) {
      fetchTransactions()
    }
  }, [showTransactions, transactions.length, fetchTransactions])

  // ✅ FIX: The early return is moved here, AFTER all hooks have been called.
  if (!user) return null

  const canModifyUser = () => {
    if (currentUserRole === "creator") return true
    if (currentUserRole === "super_admin") return user.role !== "creator"
    if (currentUserRole === "administrator") {
      return user.role !== "creator" && user.role !== "super_admin" && user.role !== "administrator"
    }
    return false
  }

  const getAvailableRoles = (): Roles[] => {
    if (!canModifyUser()) return []
    
    if (currentUserRole === "creator") {
      return ["player", "developer", "maintainer", "administrator", "super_admin"]
    }
    
    if (currentUserRole === "super_admin") {
      return ["player", "developer", "maintainer", "administrator"]
    }
    
    if (currentUserRole === "administrator") {
      return ["player", "developer", "maintainer"]
    }
    
    return []
  }

  const handleRoleChange = async () => {
    if (!selectedRole) return
    
    setLoading(true)
    try {
      const response = await fetch("/api/admin/users/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          role: selectedRole,
        }),
      })

      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, "更新角色失败"))
      }

      toast.success("角色更新成功", {
        description: `${user.fullName} 的角色已更新为 ${getRoleLabel(selectedRole)}`,
      })

      onUserUpdated()
      setShowRoleConfirm(false)
      setSelectedRole("")
    } catch (error) {
      toast.error("更新失败", { description: error instanceof Error ? error.message : "权限不足或操作失败" })
    } finally {
      setLoading(false)
    }
  }

  const handleBanUser = async () => {
    setLoading(true)
    try {
      const endpoint = user.banned ? "/api/admin/users/ban" : "/api/admin/users/ban"
      const response = await fetch(endpoint, {
        method: user.banned ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
        }),
      })

      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, user.banned ? "解封用户失败" : "封禁用户失败"))
      }

      toast.success(user.banned ? "用户已解封" : "用户已封禁", {
        description: `${user.fullName} 已${user.banned ? "解封" : "被封禁"}`,
      })

      onUserUpdated()
      setShowBanConfirm(false)
    } catch (error) {
      toast.error(user.banned ? "解封失败" : "封禁失败", { description: error instanceof Error ? error.message : "操作失败" })
    } finally {
      setLoading(false)
    }
  }

  // 处理钱包余额变更
  const handleBalanceChange = async () => {
    if (!balanceAmount || isNaN(Number(balanceAmount))) return
    
    setLoading(true)
    try {
      const response = await fetch("/api/admin/wallet/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          amount: Number(balanceAmount),
          operation: balanceOperation,
        }),
      })

      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, "修改余额失败"))
      }

      toast.success("余额修改成功", {
        description: `已${balanceOperation === "add" ? "充值" : "扣减"} $${balanceAmount}`,
      })

      onUserUpdated()
      setShowBalanceConfirm(false)
      setBalanceAmount("")
      fetchWallet() // 刷新钱包信息
      // 如果在交易记录视图，也刷新交易记录
      if (showTransactions) {
        fetchTransactions()
      }
    } catch (error) {
      toast.error("修改失败", { description: error instanceof Error ? error.message : "操作失败" })
    } finally {
      setLoading(false)
    }
  }

  // 处理钱包状态切换
  const handleWalletStatusToggle = async () => {
    if (!wallet) return
    
    setLoading(true)
    try {
      const response = await fetch("/api/admin/wallet/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          isActive: !wallet.isActive,
        }),
      })

      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, "修改钱包状态失败"))
      }

      toast.success("状态修改成功", {
        description: `钱包已${!wallet.isActive ? "激活" : "暂停"}`,
      })

      onUserUpdated()
      setShowWalletStatusConfirm(false)
      fetchWallet() // 刷新钱包信息
    } catch (error) {
      toast.error("修改失败", { description: error instanceof Error ? error.message : "操作失败" })
    } finally {
      setLoading(false)
    }
  }

  const formatTime = (timestamp: number | string) => {
    return formatDbTimestamp(timestamp, "zh-CN")
  }

  const formatUsd = (amount: number) => {
    return `$${amount.toFixed(2)}`
  }

  const getBalanceColor = (balance: number) => {
    if (balance > 10) return 'text-green-600'
    if (balance > 0) return 'text-yellow-600'
    return 'text-red-600'
  }

  const getTransactionIcon = (type: string) => {
    switch (type) {
      case 'recharge':
        return <ArrowUpCircle className="w-4 h-4 text-green-600" />
      case 'consumption':
        return <ArrowDownCircle className="w-4 h-4 text-red-600" />
      case 'adjustment':
        return <RefreshCw className="w-4 h-4 text-blue-600" />
      case 'gift':
      case 'daily_bonus':
        return <Gift className="w-4 h-4 text-purple-600" />
      default:
        return <DollarSign className="w-4 h-4 text-gray-600" />
    }
  }

  const getTransactionLabel = (type: string) => {
    switch (type) {
      case 'recharge': return '充值'
      case 'consumption': return 'API消费'
      case 'adjustment': return '管理员调整'
      case 'gift': return '礼品'
      case 'daily_bonus': return '每日奖励'
      case 'migration': return '迁移转入'
      case 'refund': return '退款'
      default: return type
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden">
          <AnimatePresence mode="wait">
            {showTransactions ? (
              // 交易记录视图
              <motion.div
                key="transactions"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
              >
                <DialogHeader>
                  <DialogTitle className="flex items-center space-x-2">
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => setShowTransactions(false)}
                      className="mr-2 p-1 h-8 w-8"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </Button>
                    <History className="w-5 h-5" />
                    <span>交易记录</span>
                  </DialogTitle>
                  <DialogDescription>
                    {user.fullName} 的钱包交易记录
                  </DialogDescription>
                </DialogHeader>

                <div className="mt-4">
                  {transactionsLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <InlineSpinner size="sm" />
                      <span className="ml-2 text-sm text-gray-500">加载交易记录...</span>
                    </div>
                  ) : transactions.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                      <History className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                      <p>暂无交易记录</p>
                    </div>
                  ) : (
                    <ScrollArea className="h-[400px] pr-4">
                      <div className="space-y-2">
                        {transactions.map((tx) => (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                          >
                            <div className="flex items-center space-x-3">
                              {getTransactionIcon(tx.type)}
                              <div>
                                <div className="flex items-center space-x-2">
                                  <span className="font-medium text-sm">
                                    {getTransactionLabel(tx.type)}
                                  </span>
                                  {tx.modelName && (
                                    <Badge variant="outline" className="text-xs">
                                      {tx.modelName}
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-xs text-gray-500">
                                  {tx.description || formatTime(tx.createdAt)}
                                </div>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className={`font-bold ${tx.amountUsd >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                {tx.amountUsd >= 0 ? '+' : ''}{formatUsd(tx.amountUsd)}
                              </div>
                              <div className="text-xs text-gray-400">
                                余额: {formatUsd(tx.balanceAfterUsd)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  )}
                </div>
              </motion.div>
            ) : (
              // 主视图
              <motion.div
                key="main"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.2 }}
              >
                <DialogHeader>
                  <DialogTitle className="flex items-center space-x-2">
                    <Settings className="w-5 h-5" />
                    <span>用户管理</span>
                  </DialogTitle>
                  <DialogDescription>
                    管理用户角色、钱包和账户状态
                  </DialogDescription>
                </DialogHeader>

                <ScrollArea className="max-h-[calc(85vh-120px)] pr-4">
                  <div className="space-y-6 py-4">
                    {/* 用户基本信息 */}
                    <div className="flex items-center space-x-4">
                      <Avatar className="h-12 w-12">
                        <AvatarImage src={user.imageUrl} alt={user.fullName} />
                        <AvatarFallback>
                          {user.firstName?.[0] || user.email?.[0] || "?"}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 flex-wrap gap-1">
                          <h3 className="text-lg font-semibold">{user.fullName}</h3>
                          <Badge className={getRoleColor(user.role)}>
                            <div className="flex items-center space-x-1">
                              {getRoleIcon(user.role)}
                              <span>{getRoleLabel(user.role)}</span>
                            </div>
                          </Badge>
                          {/* 封禁状态显示 */}
                          {user.banned && (
                            <Badge variant="destructive" className="flex items-center space-x-1">
                              <Ban className="w-3 h-3" />
                              <span>已封禁</span>
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center space-x-4 text-sm text-gray-600 mt-1">
                          {user.email && (
                            <div className="flex items-center space-x-1">
                              <Mail className="w-3 h-3" />
                              <span>{user.email}</span>
                              {user.emailVerified ? (
                                <CheckCircle className="w-3 h-3 text-green-600" />
                              ) : (
                                <XCircle className="w-3 h-3 text-orange-600" />
                              )}
                            </div>
                          )}
                          {user.phoneNumber && (
                            <div className="flex items-center space-x-1">
                              <Phone className="w-3 h-3" />
                              <span>{user.phoneNumber}</span>
                            </div>
                          )}
                        </div>
                        <div className="text-xs text-gray-500 mt-1">
                          注册时间: {formatTime(user.createdAt)}
                          {user.lastSignInAt && (
                            <span className="ml-3">
                              最后登录: {formatTime(user.lastSignInAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <Separator />

                    {/* 角色管理 */}
                    {canModifyUser() && (
                      <div className="space-y-3">
                        <h4 className="font-medium flex items-center space-x-2">
                          <Shield className="w-4 h-4" />
                          <span>角色管理</span>
                        </h4>
                        <div className="flex items-center space-x-2">
                          <Select value={selectedRole} onValueChange={(value) => setSelectedRole(value as typeof selectedRole)}>
                            <SelectTrigger className="w-48">
                              <SelectValue placeholder="选择新角色" />
                            </SelectTrigger>
                            <SelectContent>
                              {getAvailableRoles().map((role) => (
                                <SelectItem key={role} value={role}>
                                  <div className="flex items-center space-x-2">
                                    {getRoleIcon(role)}
                                    <span>{getRoleLabel(role)}</span>
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button
                            onClick={() => setShowRoleConfirm(true)}
                            disabled={!selectedRole || selectedRole === user.role}
                            size="sm"
                          >
                            更新角色
                          </Button>
                        </div>
                      </div>
                    )}

                    <Separator />

                    {/* 统一钱包管理 */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="font-medium flex items-center space-x-2">
                          <Wallet className="w-4 h-4" />
                          <span>钱包管理</span>
                        </h4>
                        {wallet && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setShowTransactions(true)}
                            className="text-xs"
                          >
                            <History className="w-3 h-3 mr-1" />
                            查看交易记录
                          </Button>
                        )}
                      </div>
                      
                      {walletLoading ? (
                        <div className="flex items-center justify-center py-4">
                          <InlineSpinner size="sm" />
                          <span className="ml-2 text-sm text-gray-500">加载钱包信息...</span>
                        </div>
                      ) : wallet ? (
                        <div className="space-y-4">
                          {/* 钱包信息 */}
                          <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium text-gray-600">钱包状态</span>
                              <div className="flex items-center space-x-2">
                                {wallet.isActive ? (
                                  <Badge variant="secondary" className="bg-green-100 text-green-700">
                                    <Activity className="w-3 h-3 mr-1" />
                                    活跃
                                  </Badge>
                                ) : (
                                  <Badge variant="destructive">
                                    暂停
                                  </Badge>
                                )}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setShowWalletStatusConfirm(true)}
                                  className="text-xs"
                                >
                                  {wallet.isActive ? "暂停钱包" : "激活钱包"}
                                </Button>
                              </div>
                            </div>

                            {/* 余额概览 */}
                            <div className="grid grid-cols-3 gap-4 text-sm">
                              <div>
                                <div className="flex items-center space-x-1 text-gray-600">
                                  <DollarSign className="w-3 h-3" />
                                  <span>总余额</span>
                                </div>
                                <div className={`text-xl font-bold ${getBalanceColor(wallet.balanceUsd)}`}>
                                  {formatUsd(wallet.balanceUsd)}
                                </div>
                              </div>
                              <div>
                                <div className="flex items-center space-x-1 text-gray-600">
                                  <TrendingUp className="w-3 h-3" />
                                  <span>累计充值</span>
                                </div>
                                <div className="font-bold text-green-600">
                                  {formatUsd(wallet.totalRechargedUsd)}
                                </div>
                              </div>
                              <div>
                                <div className="flex items-center space-x-1 text-gray-600">
                                  <TrendingDown className="w-3 h-3" />
                                  <span>累计消费</span>
                                </div>
                                <div className="font-bold text-red-600">
                                  {formatUsd(wallet.totalConsumedUsd)}
                                </div>
                              </div>
                            </div>

                            {/* 余额明细 - 通用余额 vs 专属余额 */}
                            {balanceBreakdown && (
                              <div className="pt-3 border-t border-gray-200 space-y-2">
                                <div className="text-xs font-medium text-gray-500 uppercase">余额构成</div>
                                <div className="grid grid-cols-2 gap-3">
                                  <div className="bg-white rounded p-2 border">
                                    <div className="flex items-center space-x-1 text-gray-500 text-xs">
                                      <Unlock className="w-3 h-3" />
                                      <span>通用余额</span>
                                    </div>
                                    <div className="font-semibold text-blue-600">
                                      {formatUsd(balanceBreakdown.generalBalance)}
                                    </div>
                                    <div className="text-xs text-gray-400">可用于任意游戏</div>
                                  </div>
                                  <div className="bg-white rounded p-2 border">
                                    <div className="flex items-center space-x-1 text-gray-500 text-xs">
                                      <Lock className="w-3 h-3" />
                                      <span>专属余额</span>
                                    </div>
                                    <div className="font-semibold text-purple-600">
                                      {formatUsd(balanceBreakdown.totalExclusive)}
                                    </div>
                                    <div className="text-xs text-gray-400">
                                      {balanceBreakdown.exclusiveBalances.length} 个游戏
                                    </div>
                                  </div>
                                </div>

                                {/* 专属余额明细 */}
                                {balanceBreakdown.exclusiveBalances.length > 0 && (
                                  <div className="bg-white rounded border p-2">
                                    <div className="text-xs font-medium text-gray-500 mb-2">专属余额明细</div>
                                    <div className="space-y-1 max-h-24 overflow-y-auto">
                                      {balanceBreakdown.exclusiveBalances.map((e) => (
                                        <div
                                          key={e.gameId}
                                          className="flex items-center justify-between text-xs py-1 border-b last:border-0"
                                        >
                                          <div className="flex items-center space-x-1">
                                            <Gamepad2 className="w-3 h-3 text-gray-400" />
                                            <span className="truncate max-w-[150px]" title={e.gameName}>
                                              {e.gameName}
                                            </span>
                                          </div>
                                          <span className="font-medium text-purple-600">
                                            {formatUsd(e.balance)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* 迁移信息提示 */}
                            {(wallet.migratedFromDeveloperCny !== null || wallet.migratedFromPlayerCredits !== null) && (
                              <div className="text-xs text-gray-400 pt-2 border-t border-gray-200">
                                <span className="font-medium">迁移记录:</span>
                                {wallet.migratedFromDeveloperCny !== null && (
                                  <span className="ml-2">原开发者余额 ¥{wallet.migratedFromDeveloperCny.toFixed(2)}</span>
                                )}
                                {wallet.migratedFromPlayerCredits !== null && (
                                  <span className="ml-2">原玩家积分 {wallet.migratedFromPlayerCredits}</span>
                                )}
                              </div>
                            )}
                          </div>
                          
                          {/* 余额管理 */}
                          <div className="flex items-center space-x-2">
                            <Select value={balanceOperation} onValueChange={(value: "add" | "subtract") => setBalanceOperation(value)}>
                              <SelectTrigger className="w-24">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="add">充值</SelectItem>
                                <SelectItem value="subtract">扣减</SelectItem>
                              </SelectContent>
                            </Select>
                            <div className="relative">
                              <DollarSign className="absolute left-2 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                              <Input
                                type="number"
                                placeholder="金额 (USD)"
                                value={balanceAmount}
                                onChange={(e) => setBalanceAmount(e.target.value)}
                                className="w-32 pl-7"
                                step="0.01"
                                min="0"
                              />
                            </div>
                            <Button
                              onClick={() => setShowBalanceConfirm(true)}
                              disabled={!balanceAmount || isNaN(Number(balanceAmount)) || Number(balanceAmount) <= 0}
                              size="sm"
                            >
                              {balanceOperation === "add" ? "充值" : "扣减"}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center py-4 text-gray-500">
                          <AlertTriangle className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                          <p className="text-sm">该用户还没有钱包</p>
                          <p className="text-xs text-gray-400 mt-1">钱包将在首次使用时自动创建</p>
                        </div>
                      )}
                    </div>

                    <Separator />

                    {/* 游戏赠金记录 */}
                    <div className="space-y-3">
                      <h4 className="font-medium flex items-center space-x-2">
                        <Gift className="w-4 h-4" />
                        <span>游戏赠金</span>
                        {gameBonuses.length > 0 && (
                          <Badge variant="secondary" className="text-xs">
                            {gameBonuses.length} 个游戏
                          </Badge>
                        )}
                      </h4>

                      {bonusesLoading ? (
                        <div className="flex items-center justify-center py-4">
                          <InlineSpinner size="sm" />
                          <span className="ml-2 text-sm text-gray-500">加载赠金记录...</span>
                        </div>
                      ) : gameBonuses.length === 0 ? (
                        <div className="text-center py-4 text-gray-500">
                          <Gift className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                          <p className="text-sm">暂无赠金记录</p>
                          <p className="text-xs text-gray-400 mt-1">用户尚未领取任何游戏赠金</p>
                        </div>
                      ) : (
                        <div className="bg-gray-50 rounded-lg p-3 space-y-2 max-h-48 overflow-y-auto">
                          {gameBonuses.map((bonus) => (
                            <div
                              key={bonus.id}
                              className="bg-white rounded border p-2 text-sm"
                            >
                              <div className="flex items-center justify-between mb-1">
                                <div className="flex items-center space-x-1">
                                  <Gamepad2 className="w-3 h-3 text-gray-400" />
                                  <span className="font-medium truncate max-w-[180px]" title={bonus.gameName}>
                                    {bonus.gameName}
                                  </span>
                                </div>
                                <Badge variant="outline" className="text-xs">
                                  {bonus.walletType === 'unified' ? '通用钱包' : '渠道钱包'}
                                </Badge>
                              </div>
                              <div className="flex items-center justify-between text-xs text-gray-500">
                                <div className="space-x-3">
                                  {bonus.welcomeBonus && (
                                    <span className="text-green-600">
                                      首次赠金: {formatUsd(bonus.welcomeBonus.amountUsd)}
                                    </span>
                                  )}
                                  {bonus.dailyBonus && (
                                    <span className="text-purple-600">
                                      每日赠金: {formatUsd(bonus.dailyBonus.amountUsd)}
                                    </span>
                                  )}
                                </div>
                                {bonus.dailyBonus && (
                                  <span className="flex items-center space-x-1">
                                    <Calendar className="w-3 h-3" />
                                    <span>
                                      {formatDbDate(bonus.dailyBonus.lastGrantedAt, 'zh-CN')}
                                    </span>
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <Separator />

                    {/* 用户所属组织 */}
                    <div className="space-y-3">
                      <h4 className="font-medium flex items-center space-x-2">
                        <Building2 className="w-4 h-4" />
                        <span>所属组织</span>
                        {userOrgs && (
                          <Badge variant="secondary" className="text-xs">
                            {1 + userOrgs.organizations.length} 个
                          </Badge>
                        )}
                      </h4>

                      {orgsLoading ? (
                        <div className="flex items-center justify-center py-4">
                          <InlineSpinner size="sm" />
                          <span className="ml-2 text-sm text-gray-500">加载组织信息...</span>
                        </div>
                      ) : userOrgs ? (
                        <div className="space-y-2">
                          {/* Personal Workspace */}
                          <div className="bg-blue-50 rounded-lg p-3 border border-blue-100">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-2">
                                <Avatar className="h-8 w-8 bg-blue-100">
                                  <AvatarFallback className="bg-blue-100 text-blue-600 text-sm">
                                    P
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <div className="font-medium text-sm">Personal Workspace</div>
                                  <div className="text-xs text-gray-500">个人工作区</div>
                                </div>
                              </div>
                              {onNavigateToOrganization && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    onOpenChange(false)
                                    onNavigateToOrganization(userOrgs.personalWorkspace.ownerId)
                                  }}
                                  className="text-xs"
                                >
                                  <ExternalLink className="w-3 h-3 mr-1" />
                                  查看详情
                                </Button>
                              )}
                            </div>
                            <div className="mt-2 flex items-center space-x-4 text-xs text-gray-600">
                              <span>
                                余额: <span className={getBalanceColor(userOrgs.personalWorkspace.walletBalance)}>
                                  {formatUsd(userOrgs.personalWorkspace.walletBalance)}
                                </span>
                              </span>
                              <span>透支额度: {formatUsd(userOrgs.personalWorkspace.maxOverdraft)}</span>
                              <span>游戏: {userOrgs.personalWorkspace.gamesCount} 个</span>
                            </div>
                          </div>

                          {/* Organizations */}
                          {userOrgs.organizations.map((org) => (
                            <div
                              key={org.id}
                              className="bg-gray-50 rounded-lg p-3 border hover:bg-gray-100 transition-colors"
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center space-x-2">
                                  <Avatar className="h-8 w-8">
                                    <AvatarImage src={org.imageUrl || undefined} alt={org.name} />
                                    <AvatarFallback className="bg-primary/10 text-primary text-sm">
                                      {org.name.charAt(0).toUpperCase()}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div>
                                    <div className="flex items-center space-x-2">
                                      <span className="font-medium text-sm">{org.name}</span>
                                      <Badge variant="outline" className="text-xs">
                                        {org.role === 'org:admin' ? '管理员' : '成员'}
                                      </Badge>
                                    </div>
                                    {org.slug && (
                                      <div className="text-xs text-gray-500">/{org.slug}</div>
                                    )}
                                  </div>
                                </div>
                                {onNavigateToOrganization && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      onOpenChange(false)
                                      onNavigateToOrganization(org.id)
                                    }}
                                    className="text-xs"
                                  >
                                    <ExternalLink className="w-3 h-3 mr-1" />
                                    查看详情
                                  </Button>
                                )}
                              </div>
                              <div className="mt-2 flex items-center space-x-4 text-xs text-gray-600">
                                <span>
                                  余额: <span className={getBalanceColor(org.walletBalance)}>
                                    {formatUsd(org.walletBalance)}
                                  </span>
                                </span>
                                <span>透支额度: {formatUsd(org.maxOverdraft)}</span>
                                <span>成员: {org.membersCount} 人</span>
                                <span>游戏: {org.gamesCount} 个</span>
                              </div>
                            </div>
                          ))}

                          {userOrgs.organizations.length === 0 && (
                            <div className="text-center py-2 text-xs text-gray-500">
                              该用户没有加入任何组织
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-center py-4 text-gray-500">
                          <Building2 className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                          <p className="text-sm">无法加载组织信息</p>
                        </div>
                      )}
                    </div>

                    <Separator />

                    {/* 账户管理 */}
                    {canModifyUser() && (
                      <div className="space-y-3">
                        <h4 className="font-medium flex items-center space-x-2">
                          <UserX className="w-4 h-4" />
                          <span>账户管理</span>
                        </h4>
                        <div className="flex items-center space-x-2">
                          <Button
                            variant={user.banned ? "default" : "destructive"}
                            size="sm"
                            onClick={() => setShowBanConfirm(true)}
                          >
                            {user.banned ? (
                              <>
                                <UserCheck className="w-4 h-4 mr-1" />
                                解封用户
                              </>
                            ) : (
                              <>
                                <Ban className="w-4 h-4 mr-1" />
                                封禁用户
                              </>
                            )}
                          </Button>
                          {user.banned && (
                            <span className="text-sm text-red-600">该用户当前已被封禁</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </motion.div>
            )}
          </AnimatePresence>
        </DialogContent>
      </Dialog>

      {/* 角色确认对话框 */}
      <AlertDialog open={showRoleConfirm} onOpenChange={setShowRoleConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认角色更改</AlertDialogTitle>
            <AlertDialogDescription>
              您确定要将用户 <strong>{user.fullName}</strong> 的角色从{" "}
              <strong>{getRoleLabel(user.role)}</strong> 更改为{" "}
              <strong>{selectedRole ? getRoleLabel(selectedRole) : ""}</strong> 吗？
              <br />
              <br />
              <span className="text-amber-600">
                ⚠️ 此操作将立即生效，可能会影响用户的系统访问权限。
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loading}>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleRoleChange} disabled={loading}>
              {loading ? <InlineSpinner size="sm" className="mr-2" /> : null}
              确认更改
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 封禁确认对话框 */}
      <AlertDialog open={showBanConfirm} onOpenChange={setShowBanConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{user.banned ? "确认解封用户" : "确认封禁用户"}</AlertDialogTitle>
            <AlertDialogDescription>
              您确定要{user.banned ? "解封" : "封禁"}用户 <strong>{user.fullName}</strong> 吗？
              <br />
              <br />
              <span className={user.banned ? "text-green-600" : "text-red-600"}>
                {user.banned 
                  ? "✅ 解封后用户将可以正常登录系统。"
                  : "⚠️ 封禁后用户将无法登录系统，此操作可以稍后撤销。"
                }
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loading}>取消</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleBanUser} 
              disabled={loading}
              className={user.banned ? "bg-green-600 hover:bg-green-700" : "bg-red-600 hover:bg-red-700"}
            >
              {loading ? <InlineSpinner size="sm" className="mr-2" /> : null}
              确认{user.banned ? "解封" : "封禁"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 余额确认对话框 */}
      <AlertDialog open={showBalanceConfirm} onOpenChange={setShowBalanceConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认余额操作</AlertDialogTitle>
            <AlertDialogDescription>
              您确定要为用户 <strong>{user.fullName}</strong> 的钱包{" "}
              <strong>{balanceOperation === "add" ? "充值" : "扣减"}</strong>{" "}
              <strong>${balanceAmount}</strong> 吗？
              <br />
              <br />
              {balanceOperation === "subtract" && (
                <span className="text-amber-600">
                  ⚠️ 扣减操作可能会影响用户的API调用能力。
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loading}>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleBalanceChange} disabled={loading}>
              {loading ? <InlineSpinner size="sm" className="mr-2" /> : null}
              确认操作
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 钱包状态确认对话框 */}
      <AlertDialog open={showWalletStatusConfirm} onOpenChange={setShowWalletStatusConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认钱包状态更改</AlertDialogTitle>
            <AlertDialogDescription>
              您确定要{wallet?.isActive ? "暂停" : "激活"}用户{" "}
              <strong>{user.fullName}</strong> 的钱包吗？
              <br />
              <br />
              <span className={wallet?.isActive ? "text-red-600" : "text-green-600"}>
                {wallet?.isActive 
                  ? "⚠️ 暂停后该用户将无法进行任何API调用。"
                  : "✅ 激活后该用户可以正常使用平台服务。"
                }
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loading}>取消</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleWalletStatusToggle} 
              disabled={loading}
              className={wallet?.isActive ? "bg-red-600 hover:bg-red-700" : "bg-green-600 hover:bg-green-700"}
            >
              {loading ? <InlineSpinner size="sm" className="mr-2" /> : null}
              确认{wallet?.isActive ? "暂停" : "激活"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
