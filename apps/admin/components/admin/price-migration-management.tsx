"use client"

/**
 * 价格迁移管理组件
 *
 * 将 CNY 价格字段迁移到 USD 价格字段
 * - platform_model_templates
 * - model_endpoints
 *
 * 转换率: CNY * 0.142857 = USD (1/7)
 */

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Alert, AlertDescription, AlertTitle } from "@playkit/ui"
import { Badge } from "@playkit/ui"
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
  DollarSign,
  ArrowRight,
  Database,
} from "lucide-react"

interface PriceMigrationPreview {
  totalTemplates: number
  templatesWithCnyPrices: number
  totalEndpoints: number
  endpointsWithCnyPrices: number
  usdFieldsStatus: {
    platform_templates_has_usd: boolean
    model_endpoints_has_usd: boolean
  }
  sampleTemplates: Array<{
    id: string
    model_name: string
    cny_cost_per_call: number
    input_cost_cny_per_mtok: number
    output_cost_cny_per_mtok: number
    usd_cost_per_call?: number
    input_cost_usd_per_mtok?: number
    output_cost_usd_per_mtok?: number
  }>
}

interface MigrationResult {
  success: boolean
  dryRun: boolean
  message: string
  templatesUpdated: number
  endpointsUpdated: number
  errors: Array<{
    id: string
    error: string
  }>
}

const CNY_TO_USD_RATE = 1 / 7  // ≈0.142857

export function PriceMigrationManagement() {
  const [preview, setPreview] = useState<PriceMigrationPreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [executing, setExecuting] = useState(false)
  const [result, setResult] = useState<MigrationResult | null>(null)
  const [showConfirmDialog, setShowConfirmDialog] = useState(false)
  const [migrationMode, setMigrationMode] = useState<'dryRun' | 'execute'>('dryRun')

  // 迁移选项
  const [addUsdFields, setAddUsdFields] = useState(true)
  const [migrateData, setMigrateData] = useState(true)
  const [removeCnyFields, setRemoveCnyFields] = useState(false)

  // 获取迁移预览
  const fetchPreview = async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/admin/price-migration')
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
      const response = await fetch('/api/admin/price-migration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dryRun,
          addUsdFields,
          migrateData,
          removeCnyFields,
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
          <h2 className="text-2xl font-bold">价格迁移管理</h2>
          <p className="text-gray-600 mt-1">
            将 CNY 价格字段迁移到 USD 价格字段 (汇率: 1 CNY = 0.142857 USD)
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={fetchPreview}
          disabled={loading}
        >
          <RefreshCw className="h-4 w-4 mr-2" />
          刷新
        </Button>
      </div>

      {/* Status Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-gray-600">
              模板总数
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{preview?.totalTemplates || 0}</div>
            <p className="text-xs text-gray-600 mt-1">
              {preview?.templatesWithCnyPrices || 0} 个有 CNY 价格
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-gray-600">
              端点总数
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{preview?.totalEndpoints || 0}</div>
            <p className="text-xs text-gray-600 mt-1">
              {preview?.endpointsWithCnyPrices || 0} 个有 CNY 价格
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-gray-600">
              模板 USD 字段
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center">
              {preview?.usdFieldsStatus.platform_templates_has_usd ? (
                <Badge variant="default" className="bg-green-600">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  已存在
                </Badge>
              ) : (
                <Badge variant="secondary">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  未添加
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-gray-600">
              端点 USD 字段
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center">
              {preview?.usdFieldsStatus.model_endpoints_has_usd ? (
                <Badge variant="default" className="bg-green-600">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  已存在
                </Badge>
              ) : (
                <Badge variant="secondary">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  未添加
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Migration Info */}
      <Alert>
        <Database className="h-4 w-4" />
        <AlertTitle>迁移说明</AlertTitle>
        <AlertDescription className="space-y-2">
          <p>此工具会将以下 CNY 价格字段转换为 USD 价格字段:</p>
          <ul className="list-disc list-inside space-y-1 text-sm">
            <li>cny_cost_per_call → usd_cost_per_call</li>
            <li>input_cost_cny_per_mtok → input_cost_usd_per_mtok</li>
            <li>output_cost_cny_per_mtok → output_cost_usd_per_mtok</li>
            <li>usage_limit_cny → usage_limit_usd</li>
            <li>usage_cny → usage_usd (仅端点)</li>
          </ul>
          <p className="text-sm font-semibold mt-2">
            转换率: 1 CNY = {CNY_TO_USD_RATE.toFixed(6)} USD
          </p>
        </AlertDescription>
      </Alert>

      {/* Sample Templates Preview */}
      {preview && preview.sampleTemplates.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>价格预览 (前10个模板)</CardTitle>
            <CardDescription>
              查看 CNY 价格转换为 USD 后的结果
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>模型名称</TableHead>
                    <TableHead className="text-right">CNY 每次调用</TableHead>
                    <TableHead className="text-right">USD 每次调用</TableHead>
                    <TableHead className="text-right">CNY 输入/M</TableHead>
                    <TableHead className="text-right">USD 输入/M</TableHead>
                    <TableHead className="text-right">CNY 输出/M</TableHead>
                    <TableHead className="text-right">USD 输出/M</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.sampleTemplates.map((template) => (
                    <TableRow key={template.id}>
                      <TableCell className="font-medium">{template.model_name}</TableCell>
                      <TableCell className="text-right">¥{template.cny_cost_per_call.toFixed(4)}</TableCell>
                      <TableCell className="text-right font-semibold text-green-600">
                        ${(template.usd_cost_per_call || 0).toFixed(6)}
                      </TableCell>
                      <TableCell className="text-right">¥{template.input_cost_cny_per_mtok.toFixed(4)}</TableCell>
                      <TableCell className="text-right font-semibold text-green-600">
                        ${(template.input_cost_usd_per_mtok || 0).toFixed(6)}
                      </TableCell>
                      <TableCell className="text-right">¥{template.output_cost_cny_per_mtok.toFixed(4)}</TableCell>
                      <TableCell className="text-right font-semibold text-green-600">
                        ${(template.output_cost_usd_per_mtok || 0).toFixed(6)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Migration Options */}
      <Card>
        <CardHeader>
          <CardTitle>迁移选项</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center space-x-2">
            <Checkbox
              id="addUsdFields"
              checked={addUsdFields}
              onCheckedChange={(checked) => setAddUsdFields(checked as boolean)}
              disabled={preview?.usdFieldsStatus.platform_templates_has_usd && preview?.usdFieldsStatus.model_endpoints_has_usd}
            />
            <label
              htmlFor="addUsdFields"
              className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
            >
              添加 USD 字段到数据库表
              {preview?.usdFieldsStatus.platform_templates_has_usd && preview?.usdFieldsStatus.model_endpoints_has_usd && (
                <span className="ml-2 text-xs text-gray-500">(已存在)</span>
              )}
            </label>
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="migrateData"
              checked={migrateData}
              onCheckedChange={(checked) => setMigrateData(checked as boolean)}
            />
            <label
              htmlFor="migrateData"
              className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
            >
              迁移现有数据 (CNY → USD)
            </label>
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="removeCnyFields"
              checked={removeCnyFields}
              onCheckedChange={(checked) => setRemoveCnyFields(checked as boolean)}
            />
            <label
              htmlFor="removeCnyFields"
              className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
            >
              <span className="text-red-600">移除旧的 CNY 字段（不可逆！）</span>
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Migration Actions */}
      <Card>
        <CardHeader>
          <CardTitle>执行迁移</CardTitle>
          <CardDescription>
            建议先运行 Dry Run 查看结果
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-4">
            <Button
              variant="outline"
              onClick={() => handleMigrationClick('dryRun')}
              disabled={executing}
            >
              {executing && migrationMode === 'dryRun' ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  执行中...
                </>
              ) : (
                <>
                  <PlayCircle className="h-4 w-4 mr-2" />
                  Dry Run (预览)
                </>
              )}
            </Button>

            <Button
              variant="default"
              onClick={() => handleMigrationClick('execute')}
              disabled={executing}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {executing && migrationMode === 'execute' ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  执行中...
                </>
              ) : (
                <>
                  <DollarSign className="h-4 w-4 mr-2" />
                  执行迁移
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Migration Result */}
      {result && (
        <Alert variant={result.success ? "default" : "destructive"}>
          {result.success ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          <AlertTitle>
            {result.dryRun ? 'Dry Run 结果' : '迁移结果'}
          </AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{result.message}</p>
            <div className="text-sm space-y-1">
              <p>• 模板{result.dryRun ? '将被' : '已'}更新: {result.templatesUpdated}</p>
              <p>• 端点{result.dryRun ? '将被' : '已'}更新: {result.endpointsUpdated}</p>
              {result.errors.length > 0 && (
                <div className="mt-2">
                  <p className="font-semibold">错误:</p>
                  <ul className="list-disc list-inside">
                    {result.errors.map((err, idx) => (
                      <li key={idx} className="text-xs">
                        {err.id}: {err.error}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Confirm Dialog */}
      <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认执行迁移</DialogTitle>
            <DialogDescription className="space-y-2">
              <p>你确定要执行价格迁移吗？此操作将:</p>
              <ul className="list-disc list-inside space-y-1">
                {addUsdFields && !preview?.usdFieldsStatus.platform_templates_has_usd && (
                  <li>添加 USD 字段到数据库表</li>
                )}
                {migrateData && (
                  <li>将所有 CNY 价格转换为 USD 价格</li>
                )}
                {removeCnyFields && (
                  <li className="text-red-600 font-medium">移除旧的 CNY 字段（不可撤销！）</li>
                )}
              </ul>
              <p className="font-semibold mt-4">
                影响范围: {preview?.totalTemplates} 个模板, {preview?.totalEndpoints} 个端点
              </p>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowConfirmDialog(false)}
            >
              取消
            </Button>
            <Button
              variant="default"
              onClick={() => executeMigration(false)}
              disabled={executing}
            >
              确认执行
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
