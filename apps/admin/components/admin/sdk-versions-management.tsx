"use client"

import { useState, useEffect } from "react"
import { Button } from "@playkit/ui"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Textarea } from "@playkit/ui"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
} from "@playkit/ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui"
import { toast } from "sonner"
import {
  Plus,
  Edit,
  Trash2,
  Loader2,
  Package,
  Upload,
  Archive,
  MoreVertical,
  ExternalLink,
  GitBranch,
  RefreshCw,
  Star,
  AlertTriangle,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@playkit/ui"
import Image from "next/image"
import { I18nInput } from "@playkit/ui"
import { type I18nValue, stringifyI18nValue, migrateToI18n } from "@/lib/i18n-utils"
import { formatDbTimestamp } from "@/lib/date-utils"
import { getResponseErrorMessage } from "@/lib/api-error-utils"

interface SDKVersion {
  id: string
  platform: string
  version: string
  release_tag: string
  channel: string
  download_url: string | null
  changelog: string | null
  status: 'draft' | 'published' | 'deprecated'
  min_engine_version: string | null
  is_recommended: boolean
  deprecation_reason: string | null
  created_by: string
  published_by: string | null
  published_at: string | null
  created_at: string
  updated_at: string
}

interface FormData {
  platform: string
  version: string
  releaseTag: string
  channel: string
  downloadUrl: string
  changelog: I18nValue
  minEngineVersion: string
}

const PLATFORMS = [
  { id: 'javascript', name: 'JavaScript', icon: '/JS_Logo.svg' },
  { id: 'unity', name: 'Unity', icon: '/Unity_logo.svg' },
  { id: 'godot', name: 'Godot', icon: '/Godot_icon.svg' },
  { id: 'unreal', name: 'Unreal Engine', icon: '/UE-Icon-2023-Black.svg' },
]

const STATUS_CONFIG = {
  draft: { label: '草稿', variant: 'secondary' as const },
  published: { label: '已发布', variant: 'default' as const },
  deprecated: { label: '已弃用', variant: 'destructive' as const },
}

const CHANNEL_CONFIG = {
  stable: { label: 'Stable', description: '稳定版', color: 'bg-green-500' },
  beta: { label: 'Beta', description: '公测版', color: 'bg-blue-500' },
  canary: { label: 'Canary', description: '开发版', color: 'bg-orange-500' },
}

export function SDKVersionsManagement() {
  const [versions, setVersions] = useState<SDKVersion[]>([])
  const [channels, setChannels] = useState<string[]>(['stable', 'beta', 'canary'])
  const [loading, setLoading] = useState(true)
  const [selectedPlatform, setSelectedPlatform] = useState('javascript')
  const [selectedChannel, setSelectedChannel] = useState<string | null>(null)

  // Dialog states
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deprecateDialogOpen, setDeprecateDialogOpen] = useState(false)
  const [betaWarningDialogOpen, setBetaWarningDialogOpen] = useState(false)
  const [editingVersion, setEditingVersion] = useState<SDKVersion | null>(null)
  const [deletingVersion, setDeletingVersion] = useState<SDKVersion | null>(null)
  const [deprecatingVersion, setDeprecatingVersion] = useState<SDKVersion | null>(null)
  const [deprecationReason, setDeprecationReason] = useState<I18nValue>({})
  const [pendingCreateData, setPendingCreateData] = useState<FormData | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const initialFormData: FormData = {
    platform: 'javascript',
    version: '',
    releaseTag: '',
    channel: 'stable',
    downloadUrl: '',
    changelog: {},
    minEngineVersion: '',
  }

  const [formData, setFormData] = useState<FormData>(initialFormData)

  // Fetch SDK versions
  const fetchVersions = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (selectedPlatform) params.set('platform', selectedPlatform)
      if (selectedChannel) params.set('channel', selectedChannel)

      const response = await fetch(`/api/admin/sdk-versions?${params}`)
      if (response.ok) {
        const data = await response.json()
        setVersions(data.versions || [])
        if (data.channels) {
          setChannels(data.channels)
        }
      } else {
        toast.error("获取SDK版本列表失败")
      }
    } catch (error) {
      console.error("Failed to fetch SDK versions:", error)
      toast.error("获取SDK版本列表失败")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchVersions()
  }, [selectedPlatform, selectedChannel])

  // Check if version or release tag contains beta/canary keywords
  const hasBetaOrCanaryKeyword = (version: string, releaseTag: string): boolean => {
    const keywords = ['beta', 'canary', 'alpha', 'rc', 'preview']
    const combined = `${version} ${releaseTag}`.toLowerCase()
    return keywords.some(keyword => combined.includes(keyword))
  }

  // Create new version (internal implementation)
  const doCreate = async (data: FormData) => {
    setSubmitting(true)
    try {
      const changelogStr = Object.keys(data.changelog).length > 0
        ? stringifyI18nValue(data.changelog)
        : undefined

      const response = await fetch("/api/admin/sdk-versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform: data.platform,
          version: data.version,
          releaseTag: data.releaseTag,
          channel: data.channel,
          downloadUrl: data.downloadUrl || undefined,
          changelog: changelogStr,
          minEngineVersion: data.minEngineVersion || undefined,
        }),
      })

      if (response.ok) {
        toast.success("SDK版本创建成功")
        setCreateDialogOpen(false)
        setFormData(initialFormData)
        fetchVersions()
      } else {
        toast.error(await getResponseErrorMessage(response, "创建失败"))
      }
    } catch (error) {
      console.error("Failed to create SDK version:", error)
      toast.error("创建失败")
    } finally {
      setSubmitting(false)
    }
  }

  // Create new version (with beta/canary warning check)
  const handleCreate = async () => {
    if (!formData.version || !formData.releaseTag) {
      toast.error("请填写版本号和Release Tag")
      return
    }

    // Check for beta/canary keywords in stable channel
    if (formData.channel === 'stable' && hasBetaOrCanaryKeyword(formData.version, formData.releaseTag)) {
      setPendingCreateData(formData)
      setBetaWarningDialogOpen(true)
      return
    }

    await doCreate(formData)
  }

  // Confirm create after beta warning
  const handleConfirmBetaCreate = async () => {
    if (pendingCreateData) {
      setBetaWarningDialogOpen(false)
      await doCreate(pendingCreateData)
      setPendingCreateData(null)
    }
  }

  // Update version
  const handleUpdate = async () => {
    if (!editingVersion) return

    setSubmitting(true)
    try {
      const changelogStr = Object.keys(formData.changelog).length > 0
        ? stringifyI18nValue(formData.changelog)
        : undefined

      const response = await fetch(`/api/admin/sdk-versions/${editingVersion.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: formData.version,
          releaseTag: formData.releaseTag,
          channel: formData.channel,
          downloadUrl: formData.downloadUrl || undefined,
          changelog: changelogStr,
          minEngineVersion: formData.minEngineVersion || undefined,
        }),
      })

      if (response.ok) {
        toast.success("SDK版本更新成功")
        setEditDialogOpen(false)
        setEditingVersion(null)
        fetchVersions()
      } else {
        toast.error(await getResponseErrorMessage(response, "更新失败"))
      }
    } catch (error) {
      console.error("Failed to update SDK version:", error)
      toast.error("更新失败")
    } finally {
      setSubmitting(false)
    }
  }

  // Publish version
  const handlePublish = async (version: SDKVersion) => {
    try {
      const response = await fetch(`/api/admin/sdk-versions/${version.id}/publish`, {
        method: "POST",
      })

      if (response.ok) {
        toast.success(`版本 ${version.version} 已发布`)
        fetchVersions()
      } else {
        toast.error(await getResponseErrorMessage(response, "发布失败"))
      }
    } catch (error) {
      console.error("Failed to publish SDK version:", error)
      toast.error("发布失败")
    }
  }

  // Open deprecation dialog
  const openDeprecateDialog = (version: SDKVersion) => {
    setDeprecatingVersion(version)
    setDeprecationReason({})
    setDeprecateDialogOpen(true)
  }

  // Confirm deprecation with reason
  const handleConfirmDeprecate = async () => {
    if (!deprecatingVersion) return

    setSubmitting(true)
    try {
      const reasonStr = Object.keys(deprecationReason).length > 0
        ? stringifyI18nValue(deprecationReason)
        : undefined

      const response = await fetch(`/api/admin/sdk-versions/${deprecatingVersion.id}/deprecate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deprecationReason: reasonStr }),
      })

      if (response.ok) {
        toast.success(`版本 ${deprecatingVersion.version} 已弃用`)
        setDeprecateDialogOpen(false)
        setDeprecatingVersion(null)
        setDeprecationReason({})
        fetchVersions()
      } else {
        toast.error(await getResponseErrorMessage(response, "弃用失败"))
      }
    } catch (error) {
      console.error("Failed to deprecate SDK version:", error)
      toast.error("弃用失败")
    } finally {
      setSubmitting(false)
    }
  }

  // Set version as recommended
  const handleSetRecommended = async (version: SDKVersion) => {
    try {
      const response = await fetch(`/api/admin/sdk-versions/${version.id}/set-recommended`, {
        method: "POST",
      })

      if (response.ok) {
        toast.success(`版本 ${version.version} 已设为推荐`)
        fetchVersions()
      } else {
        toast.error(await getResponseErrorMessage(response, "设置推荐失败"))
      }
    } catch (error) {
      console.error("Failed to set recommended SDK version:", error)
      toast.error("设置推荐失败")
    }
  }

  // Unset version as recommended
  const handleUnsetRecommended = async (version: SDKVersion) => {
    try {
      const response = await fetch(`/api/admin/sdk-versions/${version.id}/set-recommended`, {
        method: "DELETE",
      })

      if (response.ok) {
        toast.success(`版本 ${version.version} 已取消推荐`)
        fetchVersions()
      } else {
        toast.error(await getResponseErrorMessage(response, "取消推荐失败"))
      }
    } catch (error) {
      console.error("Failed to unset recommended SDK version:", error)
      toast.error("取消推荐失败")
    }
  }

  // Republish deprecated version
  const handleRepublish = async (version: SDKVersion) => {
    try {
      const response = await fetch(`/api/admin/sdk-versions/${version.id}/republish`, {
        method: "POST",
      })

      if (response.ok) {
        toast.success(`版本 ${version.version} 已重新发布`)
        fetchVersions()
      } else {
        toast.error(await getResponseErrorMessage(response, "重新发布失败"))
      }
    } catch (error) {
      console.error("Failed to republish SDK version:", error)
      toast.error("重新发布失败")
    }
  }

  // Delete version
  const handleDelete = async () => {
    if (!deletingVersion) return

    setSubmitting(true)
    try {
      const response = await fetch(`/api/admin/sdk-versions/${deletingVersion.id}`, {
        method: "DELETE",
      })

      if (response.ok) {
        toast.success("SDK版本已删除")
        setDeleteDialogOpen(false)
        setDeletingVersion(null)
        fetchVersions()
      } else {
        toast.error(await getResponseErrorMessage(response, "删除失败"))
      }
    } catch (error) {
      console.error("Failed to delete SDK version:", error)
      toast.error("删除失败")
    } finally {
      setSubmitting(false)
    }
  }

  // Open edit dialog
  const openEditDialog = (version: SDKVersion) => {
    setEditingVersion(version)
    setFormData({
      platform: version.platform,
      version: version.version,
      releaseTag: version.release_tag,
      channel: version.channel,
      downloadUrl: version.download_url || '',
      changelog: migrateToI18n(version.changelog),
      minEngineVersion: version.min_engine_version || '',
    })
    setEditDialogOpen(true)
  }

  // Filter versions by channel
  const filteredVersions = selectedChannel
    ? versions.filter(v => v.channel === selectedChannel)
    : versions

  // Group versions by channel
  const versionsByChannel = versions.reduce((acc, version) => {
    if (!acc[version.channel]) {
      acc[version.channel] = []
    }
    acc[version.channel].push(version)
    return acc
  }, {} as Record<string, SDKVersion[]>)

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-'
    return formatDbTimestamp(dateStr, 'zh-CN')
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">SDK 版本管理</h2>
          <p className="text-muted-foreground">管理不同平台的SDK版本和发布通道</p>
        </div>
        <Button onClick={() => {
          setFormData({ ...initialFormData, platform: selectedPlatform })
          setCreateDialogOpen(true)
        }}>
          <Plus className="mr-2 h-4 w-4" />
          添加版本
        </Button>
      </div>

      {/* Platform Tabs */}
      <Tabs value={selectedPlatform} onValueChange={setSelectedPlatform}>
        <TabsList>
          {PLATFORMS.map(platform => (
            <TabsTrigger key={platform.id} value={platform.id}>
              <Image
                src={platform.icon}
                alt={`${platform.name} logo`}
                width={16}
                height={16}
                className="mr-2"
              />
              {platform.name}
            </TabsTrigger>
          ))}
        </TabsList>

        {PLATFORMS.map(platform => (
          <TabsContent key={platform.id} value={platform.id} className="space-y-4">
            {/* Channel Filter */}
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">通道:</span>
              <Badge
                variant={selectedChannel === null ? "default" : "outline"}
                className="cursor-pointer"
                onClick={() => setSelectedChannel(null)}
              >
                全部
              </Badge>
              {channels.map(channel => {
                const config = CHANNEL_CONFIG[channel as keyof typeof CHANNEL_CONFIG]
                return (
                  <Badge
                    key={channel}
                    variant={selectedChannel === channel ? "default" : "outline"}
                    className="cursor-pointer"
                    onClick={() => setSelectedChannel(channel)}
                  >
                    <span className={`w-2 h-2 rounded-full mr-1.5 ${config?.color || 'bg-gray-500'}`} />
                    {config?.label || channel}
                  </Badge>
                )
              })}
            </div>

            {/* Versions Table */}
            <Card>
              <CardContent className="p-0">
                {loading ? (
                  <div className="flex items-center justify-center p-8">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : filteredVersions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-8 text-muted-foreground">
                    <Package className="h-12 w-12 mb-4 opacity-50" />
                    <p>暂无SDK版本</p>
                    <Button
                      variant="link"
                      onClick={() => {
                        setFormData({ ...initialFormData, platform: selectedPlatform })
                        setCreateDialogOpen(true)
                      }}
                    >
                      添加第一个版本
                    </Button>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>版本</TableHead>
                        <TableHead>通道</TableHead>
                        <TableHead>Release Tag</TableHead>
                        <TableHead>状态</TableHead>
                        <TableHead>发布时间</TableHead>
                        <TableHead className="text-right">操作</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredVersions.map(version => {
                        const channelConfig = CHANNEL_CONFIG[version.channel as keyof typeof CHANNEL_CONFIG]
                        const statusConfig = STATUS_CONFIG[version.status]
                        return (
                          <TableRow key={version.id}>
                            <TableCell className="font-mono font-medium">
                              <div className="flex items-center gap-2">
                                {version.version}
                                {version.is_recommended && (
                                  <Badge variant="outline" className="text-yellow-600 border-yellow-500">
                                    <Star className="h-3 w-3 mr-1 fill-yellow-500" />
                                    推荐
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">
                                <span className={`w-2 h-2 rounded-full mr-1.5 ${channelConfig?.color || 'bg-gray-500'}`} />
                                {channelConfig?.label || version.channel}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-sm text-muted-foreground">
                              {version.release_tag}
                            </TableCell>
                            <TableCell>
                              <Badge variant={statusConfig.variant}>
                                {statusConfig.label}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {formatDate(version.published_at)}
                            </TableCell>
                            <TableCell className="text-right">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon">
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => openEditDialog(version)}>
                                    <Edit className="mr-2 h-4 w-4" />
                                    编辑
                                  </DropdownMenuItem>
                                  {version.download_url && (
                                    <DropdownMenuItem asChild>
                                      <a href={version.download_url} target="_blank" rel="noopener noreferrer">
                                        <ExternalLink className="mr-2 h-4 w-4" />
                                        查看下载链接
                                      </a>
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuSeparator />
                                  {version.status === 'draft' && (
                                    <DropdownMenuItem onClick={() => handlePublish(version)}>
                                      <Upload className="mr-2 h-4 w-4" />
                                      发布
                                    </DropdownMenuItem>
                                  )}
                                  {version.status === 'published' && !version.is_recommended && (
                                    <DropdownMenuItem onClick={() => handleSetRecommended(version)}>
                                      <Star className="mr-2 h-4 w-4" />
                                      设为推荐
                                    </DropdownMenuItem>
                                  )}
                                  {version.status === 'published' && version.is_recommended && (
                                    <DropdownMenuItem onClick={() => handleUnsetRecommended(version)}>
                                      <Star className="mr-2 h-4 w-4" />
                                      取消推荐
                                    </DropdownMenuItem>
                                  )}
                                  {version.status === 'published' && (
                                    <DropdownMenuItem onClick={() => openDeprecateDialog(version)}>
                                      <Archive className="mr-2 h-4 w-4" />
                                      弃用
                                    </DropdownMenuItem>
                                  )}
                                  {version.status === 'deprecated' && (
                                    <DropdownMenuItem onClick={() => handleRepublish(version)}>
                                      <RefreshCw className="mr-2 h-4 w-4" />
                                      重新发布
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="text-destructive"
                                    onClick={() => {
                                      setDeletingVersion(version)
                                      setDeleteDialogOpen(true)
                                    }}
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    删除
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            {/* Channel Summary Cards */}
            {!selectedChannel && Object.keys(versionsByChannel).length > 0 && (
              <div className="grid gap-4 md:grid-cols-3">
                {channels.map(channel => {
                  const channelVersions = versionsByChannel[channel] || []
                  const publishedVersions = channelVersions.filter(v => v.status === 'published')
                  const latestPublished = publishedVersions[0]
                  const config = CHANNEL_CONFIG[channel as keyof typeof CHANNEL_CONFIG]

                  return (
                    <Card key={channel}>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium flex items-center">
                          <span className={`w-3 h-3 rounded-full mr-2 ${config?.color || 'bg-gray-500'}`} />
                          {config?.label || channel}
                        </CardTitle>
                        <CardDescription>{config?.description || channel}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        {latestPublished ? (
                          <div>
                            <p className="text-2xl font-bold font-mono">{latestPublished.version}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatDate(latestPublished.published_at)}
                            </p>
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground">暂无发布版本</p>
                        )}
                        <p className="text-xs text-muted-foreground mt-2">
                          共 {channelVersions.length} 个版本
                        </p>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>

      {/* Create Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>添加 SDK 版本</DialogTitle>
            <DialogDescription>为 {PLATFORMS.find(p => p.id === formData.platform)?.name} 添加新版本</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>平台</Label>
                <Select value={formData.platform} onValueChange={v => setFormData({ ...formData, platform: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PLATFORMS.map(platform => (
                      <SelectItem key={platform.id} value={platform.id}>
                        <div className="flex items-center gap-2">
                          <Image
                            src={platform.icon}
                            alt={`${platform.name} logo`}
                            width={16}
                            height={16}
                          />
                          {platform.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>发布通道</Label>
                <Select value={formData.channel} onValueChange={v => setFormData({ ...formData, channel: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {channels.map(channel => {
                      const config = CHANNEL_CONFIG[channel as keyof typeof CHANNEL_CONFIG]
                      return (
                        <SelectItem key={channel} value={channel}>
                          {config?.label || channel}
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>版本号 *</Label>
                <Input
                  placeholder="v1.0.0"
                  value={formData.version}
                  onChange={e => setFormData({ ...formData, version: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>GitHub Release Tag *</Label>
                <Input
                  placeholder="v1.0.0"
                  value={formData.releaseTag}
                  onChange={e => setFormData({ ...formData, releaseTag: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>下载链接 (可选，留空自动构建)</Label>
              <Input
                placeholder="https://github.com/..."
                value={formData.downloadUrl}
                onChange={e => setFormData({ ...formData, downloadUrl: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>最低引擎版本 (可选)</Label>
              <Input
                placeholder="Unity 2020.3+"
                value={formData.minEngineVersion}
                onChange={e => setFormData({ ...formData, minEngineVersion: e.target.value })}
              />
            </div>
            <I18nInput
              label="更新日志 (可选)"
              id="changelog"
              value={formData.changelog}
              onChange={(value) => setFormData({ ...formData, changelog: value })}
              multiline
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>
              取消
            </Button>
            <Button onClick={handleCreate} disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              创建
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>编辑 SDK 版本</DialogTitle>
            <DialogDescription>修改版本 {editingVersion?.version} 的信息</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>发布通道</Label>
                <Select value={formData.channel} onValueChange={v => setFormData({ ...formData, channel: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {channels.map(channel => {
                      const config = CHANNEL_CONFIG[channel as keyof typeof CHANNEL_CONFIG]
                      return (
                        <SelectItem key={channel} value={channel}>
                          {config?.label || channel}
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>版本号</Label>
                <Input
                  value={formData.version}
                  onChange={e => setFormData({ ...formData, version: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>GitHub Release Tag</Label>
              <Input
                value={formData.releaseTag}
                onChange={e => setFormData({ ...formData, releaseTag: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>下载链接</Label>
              <Input
                value={formData.downloadUrl}
                onChange={e => setFormData({ ...formData, downloadUrl: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>最低引擎版本</Label>
              <Input
                value={formData.minEngineVersion}
                onChange={e => setFormData({ ...formData, minEngineVersion: e.target.value })}
              />
            </div>
            <I18nInput
              label="更新日志"
              id="edit-changelog"
              value={formData.changelog}
              onChange={(value) => setFormData({ ...formData, changelog: value })}
              multiline
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
              取消
            </Button>
            <Button onClick={handleUpdate} disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除版本 <strong>{deletingVersion?.version}</strong> 吗？此操作无法撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Deprecation Dialog */}
      <Dialog open={deprecateDialogOpen} onOpenChange={setDeprecateDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-yellow-500" />
              弃用 SDK 版本
            </DialogTitle>
            <DialogDescription>
              确定要弃用版本 <strong>{deprecatingVersion?.version}</strong> 吗？请填写废弃原因以便用户了解。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <I18nInput
              label="废弃原因 *"
              id="deprecation-reason"
              value={deprecationReason}
              onChange={setDeprecationReason}
              multiline
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setDeprecateDialogOpen(false)
              setDeprecatingVersion(null)
              setDeprecationReason({})
            }}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmDeprecate}
              disabled={submitting || Object.keys(deprecationReason).length === 0}
            >
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              确认弃用
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Beta/Canary Warning Dialog */}
      <AlertDialog open={betaWarningDialogOpen} onOpenChange={setBetaWarningDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-yellow-500" />
              检测到预发布版本标识
            </AlertDialogTitle>
            <AlertDialogDescription>
              您正在将包含预发布标识（beta/canary/alpha/rc/preview）的版本添加到 <strong>Stable</strong> 通道。
              <br /><br />
              通常预发布版本应该发布到 Beta 或 Canary 通道。确定要继续吗？
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => {
              setBetaWarningDialogOpen(false)
              setPendingCreateData(null)
            }}>
              取消
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmBetaCreate}>
              确认添加到 Stable
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
