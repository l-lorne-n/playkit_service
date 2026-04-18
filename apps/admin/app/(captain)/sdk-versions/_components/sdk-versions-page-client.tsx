"use client"

import * as React from "react"
import Image from "next/image"
import {
  AlertTriangle,
  Archive,
  Edit,
  ExternalLink,
  MoreVertical,
  Package,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  Upload,
} from "lucide-react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Tabs,
  TabsList,
  TabsTrigger,
  ToggleGroup,
  ToggleGroupItem,
} from "@playkit/ui"
import type { Roles } from "@playkit/auth"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
} from "@playkit/console/components"
import { useTableState } from "@playkit/console/hooks"
import { formatDbTimestamp } from "@/lib/date-utils"
import {
  SDK_CHANNEL_META,
  SDK_PLATFORMS,
  SDK_STATUS_LABEL,
  type SDKPlatform,
  type SDKVersionRow,
} from "../_types"
import {
  deleteSDKVersionAction,
  publishSDKVersionAction,
  republishSDKVersionAction,
  setRecommendedSDKVersionAction,
  unsetRecommendedSDKVersionAction,
} from "../_actions"
import { SDKVersionFormDialog } from "./sdk-version-form-dialog"
import { DeprecateDialog } from "./deprecate-dialog"

type Props = {
  rows: SDKVersionRow[]
  channels: string[]
  platform: string
  channel: string
  viewerRole: Roles
}

export function SDKVersionsPageClient({
  rows,
  channels,
  platform,
  channel,
  viewerRole,
}: Props) {
  const { update } = useTableState()
  const [createOpen, setCreateOpen] = React.useState(false)
  const [editTarget, setEditTarget] = React.useState<SDKVersionRow | null>(null)
  const [deprecateTarget, setDeprecateTarget] =
    React.useState<SDKVersionRow | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<SDKVersionRow | null>(null)
  const [publishTarget, setPublishTarget] = React.useState<SDKVersionRow | null>(
    null,
  )
  const [republishTarget, setRepublishTarget] =
    React.useState<SDKVersionRow | null>(null)
  const [recommendTarget, setRecommendTarget] =
    React.useState<SDKVersionRow | null>(null)
  const [unrecommendTarget, setUnrecommendTarget] =
    React.useState<SDKVersionRow | null>(null)

  const canDelete =
    viewerRole === "administrator" ||
    viewerRole === "super_admin" ||
    viewerRole === "creator"

  const filteredRows = React.useMemo(
    () => (channel ? rows.filter((r) => r.channel === channel) : rows),
    [rows, channel],
  )

  const columns: DataTableColumn<SDKVersionRow>[] = [
    {
      key: "version",
      header: "版本",
      cell: (r) => (
        <div className="flex items-center gap-2 font-mono font-medium">
          {r.version}
          {r.isRecommended ? (
            <Badge variant="outline" className="gap-1 border-yellow-500 text-yellow-600">
              <Star className="h-3 w-3 fill-yellow-500" />
              推荐
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      key: "channel",
      header: "通道",
      width: "120px",
      cell: (r) => {
        const meta = SDK_CHANNEL_META[r.channel]
        return (
          <Badge variant="outline" className="gap-1.5">
            <span className={`h-2 w-2 rounded-full ${meta?.color ?? "bg-gray-500"}`} />
            {meta?.label ?? r.channel}
          </Badge>
        )
      },
    },
    {
      key: "releaseTag",
      header: "Release Tag",
      width: "200px",
      cell: (r) => (
        <span className="font-mono text-sm text-muted-foreground">
          {r.releaseTag}
        </span>
      ),
    },
    {
      key: "status",
      header: "状态",
      width: "100px",
      cell: (r) => {
        const label = SDK_STATUS_LABEL[r.status]
        const variant: "secondary" | "default" | "destructive" =
          r.status === "draft"
            ? "secondary"
            : r.status === "published"
              ? "default"
              : "destructive"
        return <Badge variant={variant}>{label}</Badge>
      },
    },
    {
      key: "publishedAt",
      header: "发布时间",
      width: "180px",
      cell: (r) => (
        <span className="text-xs text-muted-foreground">
          {r.publishedAt ? formatDbTimestamp(r.publishedAt, "zh-CN") : "—"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      width: "80px",
      align: "right",
      cell: (r) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setEditTarget(r)}>
              <Edit className="mr-2 h-4 w-4" />
              编辑
            </DropdownMenuItem>
            {r.downloadUrl ? (
              <DropdownMenuItem asChild>
                <a href={r.downloadUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="mr-2 h-4 w-4" />
                  查看下载链接
                </a>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            {r.status === "draft" ? (
              <DropdownMenuItem onClick={() => setPublishTarget(r)}>
                <Upload className="mr-2 h-4 w-4" />
                发布
              </DropdownMenuItem>
            ) : null}
            {r.status === "published" && !r.isRecommended ? (
              <DropdownMenuItem onClick={() => setRecommendTarget(r)}>
                <Star className="mr-2 h-4 w-4" />
                设为推荐
              </DropdownMenuItem>
            ) : null}
            {r.status === "published" && r.isRecommended ? (
              <DropdownMenuItem onClick={() => setUnrecommendTarget(r)}>
                <Star className="mr-2 h-4 w-4" />
                取消推荐
              </DropdownMenuItem>
            ) : null}
            {r.status === "published" ? (
              <DropdownMenuItem onClick={() => setDeprecateTarget(r)}>
                <Archive className="mr-2 h-4 w-4" />
                废弃
              </DropdownMenuItem>
            ) : null}
            {r.status === "deprecated" ? (
              <DropdownMenuItem onClick={() => setRepublishTarget(r)}>
                <RefreshCw className="mr-2 h-4 w-4" />
                重新发布
              </DropdownMenuItem>
            ) : null}
            {canDelete ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={() => setDeleteTarget(r)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  删除
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ]

  const versionsByChannel = React.useMemo(() => {
    const acc: Record<string, SDKVersionRow[]> = {}
    for (const v of rows) {
      ;(acc[v.channel] ??= []).push(v)
    }
    return acc
  }, [rows])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">SDK 版本管理</h2>
          <p className="text-sm text-muted-foreground">
            管理不同平台的 SDK 版本和发布通道
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          添加版本
        </Button>
      </div>

      <Tabs
        value={platform}
        onValueChange={(v) =>
          update({ filters: { platform: v }, page: 1 })
        }
      >
        <TabsList>
          {SDK_PLATFORMS.map((p) => (
            <TabsTrigger key={p.id} value={p.id}>
              <Image
                src={p.icon}
                alt={p.name}
                width={16}
                height={16}
                className="mr-2"
              />
              {p.name}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">通道：</span>
        <ToggleGroup
          type="single"
          value={channel}
          onValueChange={(v) =>
            update({ filters: { channel: v || null }, page: 1 })
          }
        >
          <ToggleGroupItem value="" aria-label="全部">
            全部
          </ToggleGroupItem>
          {channels.map((c) => {
            const meta = SDK_CHANNEL_META[c]
            return (
              <ToggleGroupItem key={c} value={c} aria-label={meta?.label ?? c} className="gap-1.5">
                <span className={`h-2 w-2 rounded-full ${meta?.color ?? "bg-gray-500"}`} />
                {meta?.label ?? c}
              </ToggleGroupItem>
            )
          })}
        </ToggleGroup>
      </div>

      <Card>
        <CardContent className="p-0">
          {filteredRows.length === 0 && rows.length > 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-muted-foreground">
              <Package className="mb-4 h-12 w-12 opacity-50" />
              <p>无匹配结果，请调整筛选条件</p>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-muted-foreground">
              <Package className="mb-4 h-12 w-12 opacity-50" />
              <p>暂无 SDK 版本</p>
              <Button variant="link" onClick={() => setCreateOpen(true)}>
                添加第一个版本
              </Button>
            </div>
          ) : (
            <DataTable
              columns={columns}
              rows={filteredRows}
              rowKey={(r) => r.id}
              emptyTitle="暂无 SDK 版本"
            />
          )}
        </CardContent>
      </Card>

      {!channel && Object.keys(versionsByChannel).length > 0 ? (
        <div className="grid gap-4 md:grid-cols-3">
          {channels.map((c) => {
            const channelVersions = versionsByChannel[c] || []
            const latest = channelVersions.find((v) => v.status === "published")
            const meta = SDK_CHANNEL_META[c]
            return (
              <Card key={c}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center text-sm font-medium">
                    <span
                      className={`mr-2 h-3 w-3 rounded-full ${meta?.color ?? "bg-gray-500"}`}
                    />
                    {meta?.label ?? c}
                  </CardTitle>
                  <CardDescription>{meta?.description ?? c}</CardDescription>
                </CardHeader>
                <CardContent>
                  {latest ? (
                    <>
                      <p className="font-mono text-2xl font-bold">
                        {latest.version}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {latest.publishedAt
                          ? formatDbTimestamp(latest.publishedAt, "zh-CN")
                          : "—"}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">暂无发布版本</p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    共 {channelVersions.length} 个版本
                  </p>
                </CardContent>
              </Card>
            )
          })}
        </div>
      ) : null}

      {/* Create dialog */}
      <SDKVersionFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        mode="create"
        channels={channels}
        defaultPlatform={platform as SDKPlatform}
      />

      {/* Edit dialog */}
      {editTarget ? (
        <SDKVersionFormDialog
          open
          onOpenChange={(o) => !o && setEditTarget(null)}
          mode="edit"
          channels={channels}
          initial={editTarget}
        />
      ) : null}

      {/* Deprecate dialog */}
      {deprecateTarget ? (
        <DeprecateDialog
          open
          onOpenChange={(o) => !o && setDeprecateTarget(null)}
          version={deprecateTarget}
        />
      ) : null}

      {publishTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setPublishTarget(null)}
          title="发布 SDK 版本"
          description={
            <p>
              确认发布版本 <strong>{publishTarget.version}</strong> 吗？
            </p>
          }
          confirmLabel="确认发布"
          action={() => publishSDKVersionAction({ id: publishTarget.id })}
          successToast="版本已发布"
        />
      ) : null}

      {republishTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setRepublishTarget(null)}
          title="重新发布"
          description={
            <p>
              确认重新发布已废弃的版本{" "}
              <strong>{republishTarget.version}</strong> 吗？
            </p>
          }
          confirmLabel="确认重新发布"
          action={() =>
            republishSDKVersionAction({ id: republishTarget.id })
          }
          successToast="版本已重新发布"
        />
      ) : null}

      {recommendTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setRecommendTarget(null)}
          title="设为推荐版本"
          description={
            <p>
              将版本 <strong>{recommendTarget.version}</strong> 设为推荐？
              同通道的其他推荐会被取消。
            </p>
          }
          confirmLabel="设为推荐"
          action={() =>
            setRecommendedSDKVersionAction({ id: recommendTarget.id })
          }
          successToast="已设为推荐"
        />
      ) : null}

      {unrecommendTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setUnrecommendTarget(null)}
          title="取消推荐"
          description={
            <p>
              取消版本 <strong>{unrecommendTarget.version}</strong>{" "}
              的推荐标记？
            </p>
          }
          confirmLabel="确认取消"
          action={() =>
            unsetRecommendedSDKVersionAction({ id: unrecommendTarget.id })
          }
          successToast="已取消推荐"
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          variant="destructive"
          title="删除 SDK 版本"
          description={
            <div className="space-y-2 text-sm">
              <p className="flex items-center gap-1 text-destructive">
                <AlertTriangle className="h-4 w-4" />
                此操作不可撤销
              </p>
              <p>
                即将删除版本 <strong>{deleteTarget.version}</strong>。
              </p>
            </div>
          }
          confirmLabel="确认删除"
          action={() => deleteSDKVersionAction({ id: deleteTarget.id })}
          successToast="版本已删除"
        />
      ) : null}
    </div>
  )
}
