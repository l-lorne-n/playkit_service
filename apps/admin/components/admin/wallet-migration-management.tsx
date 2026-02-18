"use client"

/**
 * 系统迁移管理组件
 *
 * 提供综合性系统迁移管理界面：
 * - 钱包迁移：user_credits + developer_accounts → unified_wallet
 * - 用户表重建：从钱包表创建 users 记录
 * - 旧表禁用：重命名旧钱包表
 */

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Alert, AlertDescription, AlertTitle } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Progress } from "@playkit/ui"
import { Checkbox } from "@playkit/ui"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@playkit/ui"
import { toast } from "sonner"
import {
  Loader2,
  RefreshCw,
  PlayCircle,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Wallet,
  Users,
  DollarSign,
  ArrowRight,
  Info,
  Database,
  UserPlus,
  Archive,
} from "lucide-react"

interface MigrationPreview {
  // 钱包统计
  totalWallets: number
  totalBalanceUsd: number
  totalRechargedUsd: number
  totalConsumedUsd: number
  // 迁移来源统计
  migratedWallets: number
  migratedFromDeveloperCny: number
  migratedFromPlayerCredits: number
  // 用户表统计
  usersTableStats: {
    totalInUsersTable: number
    pendingUserCreation: number
    fromMigration: number
    fromWebhook: number
  }
  // 旧表状态
  legacyTablesStatus: {
    userCreditsExists: boolean
    developerAccountsExists: boolean
    isDeprecated: boolean
  }
  wallets: Array<{
    userId: string
    balanceUsd: number
    totalRechargedUsd: number
    totalConsumedUsd: number
    migratedFromDeveloperCny: number | null
    migratedFromPlayerCredits: number | null
    hasUserRecord: boolean
    createdAt: string
  }>
}

interface MigrationResult {
  success: boolean
  dryRun: boolean
  totalProcessed: number
  successCount: number
  failedCount: number
  skippedCount: number
  totalUsdMigrated: number
  usersCreated: number
  usersSkipped: number
  message: string
  errors: Array<{
    userId: string
    error: string
  }>
}

export function WalletMigrationManagement() {
  const [preview, setPreview] = useState<MigrationPreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [executing, setExecuting] = useState(false)
  const [result, setResult] = useState<MigrationResult | null>(null)
  const [showConfirmDialog, setShowConfirmDialog] = useState(false)
  const [migrationMode, setMigrationMode] = useState<'dryRun' | 'execute'>('dryRun')

  // 迁移选项
  const [migrateWallets, setMigrateWallets] = useState(true)
  const [createUsers, setCreateUsers] = useState(true)
  const [deprecateTables, setDeprecateTables] = useState(false)

  // 获取迁移预览
  const fetchPreview = async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/admin/wallet-migration')
      if (!response.ok) {
        throw new Error('Failed to fetch migration preview')
      }
      const data = await response.json()
      setPreview(data)
    } catch (error) {
      console.error('Error fetching preview:', error)
      toast.error('获取迁移预览失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchPreview()
  }, [])

  // 执行迁移
  const executeMigration = async (dryRun: boolean) => {
    setExecuting(true)
    setResult(null)
    try {
      const response = await fetch('/api/admin/wallet-migration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dryRun,
          migrateWallets,
          createUsers,
          deprecateTables: dryRun ? false : deprecateTables // Dry run 时不禁用旧表
        })
      })

      if (!response.ok) {
        throw new Error('Migration failed')
      }

      const data: MigrationResult = await response.json()
      setResult(data)

      if (data.success) {
        toast.success(dryRun ? 'Dry run 完成' : '迁移执行成功')
        if (!dryRun) {
          await fetchPreview()
        }
      } else {
        toast.error('迁移过程中出现错误')
      }
    } catch (error) {
      console.error('Migration error:', error)
      toast.error('迁移执行失败')
    } finally {
      setExecuting(false)
      setShowConfirmDialog(false)
    }
  }

  const handleMigrationClick = (mode: 'dryRun' | 'execute') => {
    setMigrationMode(mode)
    if (mode === 'execute') {
      setShowConfirmDialog(true)
    } else {
      executeMigration(true)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">系统迁移管理</h2>
          <p className="text-muted-foreground">
            钱包迁移 + 用户表重建 + 旧表禁用
          </p>
        </div>
        <Button variant="outline" onClick={fetchPreview} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          刷新
        </Button>
      </div>

      {/* 警告信息 */}
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>重要提示</AlertTitle>
        <AlertDescription>
          系统迁移是不可逆操作。请在执行实际迁移前，先运行 Dry Run 测试确认迁移结果。
          迁移将把开发者CNY余额和玩家Credits转换为USD余额，并创建统一用户记录。
        </AlertDescription>
      </Alert>

      {/* 统计卡片 - 钱包迁移 */}
      {preview && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <Wallet className="h-4 w-4" />
                  统一钱包数
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{preview.totalWallets}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                  从旧表迁移
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">{preview.migratedWallets}</div>
                <Progress
                  value={preview.totalWallets > 0 ? (preview.migratedWallets / preview.totalWallets) * 100 : 0}
                  className="mt-2"
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-blue-500" />
                  总余额 (USD)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-blue-600">
                  ${(preview.totalBalanceUsd || 0).toFixed(2)}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-green-500" />
                  总充值 (USD)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">
                  ${(preview.totalRechargedUsd || 0).toFixed(2)}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 统计卡片 - 用户表 */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  Users 表记录
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{preview.usersTableStats.totalInUsersTable}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-orange-500" />
                  待创建用户
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-orange-600">
                  {preview.usersTableStats.pendingUserCreation}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <Database className="h-4 w-4 text-purple-500" />
                  来自迁移
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-purple-600">
                  {preview.usersTableStats.fromMigration}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <Archive className="h-4 w-4" />
                  旧表状态
                </CardTitle>
              </CardHeader>
              <CardContent>
                {preview.legacyTablesStatus.isDeprecated ? (
                  <Badge variant="secondary" className="bg-green-100 text-green-700">
                    已禁用
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-yellow-700">
                    活跃
                  </Badge>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* 迁移来源统计 */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-5 w-5" />
            迁移来源统计
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex items-center gap-4 p-4 bg-muted rounded-lg">
              <div className="text-center">
                <div className="text-lg font-semibold">开发者 CNY (已迁移)</div>
                <div className="text-sm text-muted-foreground">
                  ¥{(preview?.migratedFromDeveloperCny || 0).toFixed(2)}
                </div>
              </div>
              <ArrowRight className="h-6 w-6 text-muted-foreground" />
              <div className="text-center">
                <div className="text-lg font-semibold">转换后 USD</div>
                <div className="text-sm text-muted-foreground">
                  CNY ÷ 7 = ${((preview?.migratedFromDeveloperCny || 0) / 7).toFixed(2)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 bg-muted rounded-lg">
              <div className="text-center">
                <div className="text-lg font-semibold">玩家 Credits (已迁移)</div>
                <div className="text-sm text-muted-foreground">
                  {(preview?.migratedFromPlayerCredits || 0).toFixed(2)} Credits
                </div>
              </div>
              <ArrowRight className="h-6 w-6 text-muted-foreground" />
              <div className="text-center">
                <div className="text-lg font-semibold">转换后 USD</div>
                <div className="text-sm text-muted-foreground">
                  Credits ÷ 10 ÷ 7 = ${((preview?.migratedFromPlayerCredits || 0) / 10 / 7).toFixed(2)}
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 迁移选项 */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PlayCircle className="h-5 w-5" />
            迁移选项
          </CardTitle>
          <CardDescription>
            选择要执行的迁移操作。建议先运行 Dry Run 测试。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center space-x-2">
            <Checkbox
              id="migrateWallets"
              checked={migrateWallets}
              onCheckedChange={(checked) => setMigrateWallets(checked === true)}
            />
            <label htmlFor="migrateWallets" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
              迁移钱包余额（user_credits + developer_accounts → unified_wallet）
            </label>
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="createUsers"
              checked={createUsers}
              onCheckedChange={(checked) => setCreateUsers(checked === true)}
            />
            <label htmlFor="createUsers" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
              创建用户记录（从钱包表 user_id 创建 users 记录）
            </label>
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="deprecateTables"
              checked={deprecateTables}
              onCheckedChange={(checked) => setDeprecateTables(checked === true)}
            />
            <label htmlFor="deprecateTables" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 text-red-600">
              禁用旧表（重命名为 _deprecated_*，不可逆！）
            </label>
          </div>

          <div className="flex gap-4 pt-4">
            <Button
              variant="outline"
              onClick={() => handleMigrationClick('dryRun')}
              disabled={executing || (!migrateWallets && !createUsers)}
            >
              {executing && migrationMode === 'dryRun' ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <PlayCircle className="h-4 w-4 mr-2" />
              )}
              Dry Run 测试
            </Button>

            <Button
              variant="destructive"
              onClick={() => handleMigrationClick('execute')}
              disabled={executing || (!migrateWallets && !createUsers)}
            >
              {executing && migrationMode === 'execute' ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Wallet className="h-4 w-4 mr-2" />
              )}
              执行迁移
            </Button>

            {preview?.usersTableStats.pendingUserCreation === 0 &&
             !preview?.legacyTablesStatus.userCreditsExists &&
             !preview?.legacyTablesStatus.developerAccountsExists && (
              <Badge variant="secondary" className="ml-2">
                所有迁移已完成
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 迁移结果 */}
      {result && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {result.success ? (
                <CheckCircle2 className="h-5 w-5 text-green-500" />
              ) : (
                <XCircle className="h-5 w-5 text-red-500" />
              )}
              迁移结果 {result.dryRun && <Badge variant="outline">Dry Run</Badge>}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">{result.message}</p>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div className="text-center p-3 bg-muted rounded-lg">
                <div className="text-2xl font-bold">{result.totalProcessed}</div>
                <div className="text-sm text-muted-foreground">钱包处理</div>
              </div>
              <div className="text-center p-3 bg-green-50 rounded-lg">
                <div className="text-2xl font-bold text-green-600">{result.successCount}</div>
                <div className="text-sm text-muted-foreground">钱包成功</div>
              </div>
              <div className="text-center p-3 bg-red-50 rounded-lg">
                <div className="text-2xl font-bold text-red-600">{result.failedCount}</div>
                <div className="text-sm text-muted-foreground">钱包失败</div>
              </div>
              <div className="text-center p-3 bg-purple-50 rounded-lg">
                <div className="text-2xl font-bold text-purple-600">{result.usersCreated}</div>
                <div className="text-sm text-muted-foreground">用户创建</div>
              </div>
              <div className="text-center p-3 bg-blue-50 rounded-lg">
                <div className="text-2xl font-bold text-blue-600">
                  ${result.totalUsdMigrated.toFixed(2)}
                </div>
                <div className="text-sm text-muted-foreground">迁移USD</div>
              </div>
            </div>

            {result.errors.length > 0 && (
              <Alert variant="destructive">
                <AlertTitle>错误详情</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc list-inside mt-2 space-y-1">
                    {result.errors.map((err, idx) => (
                      <li key={idx} className="text-sm">
                        {err.userId}: {err.error}
                      </li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      )}

      {/* 钱包列表预览 */}
      {preview && preview.wallets.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>钱包列表预览</CardTitle>
            <CardDescription>
              显示前 {Math.min(preview.wallets.length, 100)} 条记录
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="max-h-96 overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>用户ID</TableHead>
                    <TableHead className="text-right">余额 USD</TableHead>
                    <TableHead className="text-right">总充值</TableHead>
                    <TableHead className="text-right">总消费</TableHead>
                    <TableHead>迁移来源</TableHead>
                    <TableHead>用户记录</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.wallets.slice(0, 100).map((wallet) => (
                    <TableRow key={wallet.userId}>
                      <TableCell className="font-mono text-xs">
                        {wallet.userId.substring(0, 20)}...
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        ${(wallet.balanceUsd || 0).toFixed(4)}
                      </TableCell>
                      <TableCell className="text-right text-green-600">
                        ${(wallet.totalRechargedUsd || 0).toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right text-red-600">
                        ${(wallet.totalConsumedUsd || 0).toFixed(4)}
                      </TableCell>
                      <TableCell>
                        {wallet.migratedFromDeveloperCny !== null || wallet.migratedFromPlayerCredits !== null ? (
                          <Badge variant="secondary" className="bg-purple-100 text-purple-700">
                            旧表迁移
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-gray-700">
                            新注册
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {wallet.hasUserRecord ? (
                          <Badge variant="secondary" className="bg-blue-100 text-blue-700">
                            已创建
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-orange-700">
                            待创建
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 确认对话框 */}
      <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-500" />
              确认执行迁移
            </DialogTitle>
            <DialogDescription>
              您即将执行系统迁移操作。此操作将：
              <ul className="list-disc list-inside mt-2 space-y-1">
                {migrateWallets && (
                  <li>从旧表迁移钱包数据到统一钱包（如果旧表存在）</li>
                )}
                {createUsers && (
                  <li>创建 {preview?.usersTableStats?.pendingUserCreation || 0} 条用户记录</li>
                )}
                {deprecateTables && (
                  <li className="text-red-600 font-medium">禁用旧表（重命名，不可撤销！）</li>
                )}
                <li>此操作不可撤销</li>
              </ul>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowConfirmDialog(false)}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={() => executeMigration(false)}
              disabled={executing}
            >
              {executing ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Wallet className="h-4 w-4 mr-2" />
              )}
              确认执行
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
