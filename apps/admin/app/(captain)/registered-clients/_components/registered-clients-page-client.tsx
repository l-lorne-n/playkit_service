"use client"

import * as React from "react"
import {
  Copy,
  Edit,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Switch,
} from "@playkit/ui"
import { toast } from "sonner"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  PageToolbar,
} from "@playkit/console/components"
import { useAction } from "@playkit/console/hooks"
import { useTableState } from "@playkit/console/hooks"
import { formatDbTimestamp } from "@/lib/date-utils"
import type { RegisteredClientRow } from "../_types"
import {
  deleteRegisteredClientAction,
  regenerateRegisteredClientSecretAction,
  toggleRegisteredClientActiveAction,
} from "../_actions"
import { CreateClientDialog } from "./create-client-dialog"
import { EditClientDialog } from "./edit-client-dialog"

type Props = {
  rows: RegisteredClientRow[]
  total: number
  search: string
}

export function RegisteredClientsPageClient({ rows, total, search }: Props) {
  const { update } = useTableState({ search })
  const [searchValue, setSearchValue] = React.useState(search)
  const [createOpen, setCreateOpen] = React.useState(false)
  const [editTarget, setEditTarget] = React.useState<RegisteredClientRow | null>(
    null,
  )
  const [deleteTarget, setDeleteTarget] = React.useState<RegisteredClientRow | null>(
    null,
  )
  const [regenTarget, setRegenTarget] = React.useState<RegisteredClientRow | null>(
    null,
  )
  const [revealedSecret, setRevealedSecret] = React.useState<string | null>(null)

  React.useEffect(() => setSearchValue(search), [search])
  React.useEffect(() => {
    if (searchValue === search) return
    const t = setTimeout(() => update({ search: searchValue, page: 1 }), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue])

  const { run: toggleActive, isPending: toggling } = useAction(
    toggleRegisteredClientActiveAction,
    {
      errorToast: true,
      onSuccess: (data) =>
        toast.success(data.isActive ? "已启用客户端" : "已停用客户端"),
    },
  )

  const columns: DataTableColumn<RegisteredClientRow>[] = [
    {
      key: "clientId",
      header: "Client ID",
      cell: (r) => <span className="font-mono text-sm">{r.clientId}</span>,
    },
    {
      key: "clientName",
      header: "名称",
      cell: (r) => (
        <div className="flex flex-col">
          <span className="font-medium">{r.clientName}</span>
          {r.notes ? (
            <span className="truncate text-xs text-muted-foreground">
              {r.notes}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "autoConsent",
      header: "自动授权",
      width: "100px",
      cell: (r) => (
        <Badge variant={r.autoConsent ? "default" : "secondary"}>
          {r.autoConsent ? "已开启" : "已关闭"}
        </Badge>
      ),
    },
    {
      key: "scopes",
      header: "允许的 Scopes",
      cell: (r) => (
        <div className="flex flex-wrap gap-1">
          {r.allowedScopes.length === 0 ? (
            <span className="text-xs text-muted-foreground">—</span>
          ) : (
            r.allowedScopes.map((s) => (
              <Badge key={s} variant="outline" className="text-xs">
                {s}
              </Badge>
            ))
          )}
        </div>
      ),
    },
    {
      key: "isActive",
      header: "启用",
      width: "80px",
      cell: (r) => (
        <Switch
          checked={r.isActive}
          disabled={toggling}
          onCheckedChange={(v) =>
            void toggleActive({ id: r.id, isActive: v })
          }
        />
      ),
    },
    {
      key: "createdAt",
      header: "创建时间",
      width: "180px",
      cell: (r) => (
        <span className="text-xs text-muted-foreground">
          {r.createdAt ? formatDbTimestamp(r.createdAt, "zh-CN") : "—"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      width: "140px",
      align: "right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            title="编辑"
            onClick={(e) => {
              e.stopPropagation()
              setEditTarget(r)
            }}
          >
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="重新生成密钥"
            onClick={(e) => {
              e.stopPropagation()
              setRegenTarget(r)
            }}
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="删除"
            onClick={(e) => {
              e.stopPropagation()
              setDeleteTarget(r)
            }}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>OAuth 注册客户端</CardTitle>
          <CardDescription>
            管理可以使用 auto-consent 的 API 客户端，查看/重置客户端密钥。
          </CardDescription>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          添加客户端
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <PageToolbar
          search={searchValue}
          onSearchChange={setSearchValue}
          searchPlaceholder="按 Client ID / 名称 / 备注搜索……"
        />
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyTitle="暂无注册客户端"
          emptyDescription="点击上方按钮添加第一个 OAuth 客户端"
        />
        <div className="text-xs text-muted-foreground">共 {total} 条记录</div>
      </CardContent>

      <CreateClientDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSecretRevealed={setRevealedSecret}
      />

      {editTarget ? (
        <EditClientDialog
          open
          onOpenChange={(o) => !o && setEditTarget(null)}
          client={editTarget}
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          variant="destructive"
          title="删除客户端"
          description={
            <div className="space-y-2 text-sm">
              <p>
                即将删除客户端 <strong>{deleteTarget.clientName}</strong>（
                {deleteTarget.clientId}）。
              </p>
              <p className="text-destructive">
                此操作不可撤销。使用此 Client ID 的应用将立即失去访问权限。
              </p>
            </div>
          }
          confirmLabel="确认删除"
          action={() =>
            deleteRegisteredClientAction({ id: deleteTarget.id })
          }
          successToast="客户端已删除"
        />
      ) : null}

      {regenTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setRegenTarget(null)}
          variant="destructive"
          title="重新生成密钥"
          description={
            <div className="space-y-2 text-sm">
              <p>
                为 <strong>{regenTarget.clientName}</strong> 生成新的 Client Secret？
              </p>
              <p className="text-destructive">旧密钥将立即失效，使用旧密钥的应用需要更新配置。</p>
            </div>
          }
          confirmLabel="确认重新生成"
          action={async () => {
            const r = await regenerateRegisteredClientSecretAction({
              id: regenTarget.id,
            })
            if (r.ok) setRevealedSecret(r.data.clientSecret)
            return r
          }}
          successToast="新密钥已生成，请立即复制保存"
        />
      ) : null}

      {/* Secret display dialog */}
      <Dialog
        open={Boolean(revealedSecret)}
        onOpenChange={(o) => !o && setRevealedSecret(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Client Secret</DialogTitle>
            <DialogDescription className="text-destructive">
              请立即复制并妥善保存，关闭此弹窗后将无法再次查看。
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-md bg-muted p-3">
            <code className="flex-1 break-all text-sm">{revealedSecret}</code>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                if (revealedSecret) {
                  navigator.clipboard.writeText(revealedSecret)
                  toast.success("已复制到剪贴板")
                }
              }}
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setRevealedSecret(null)}>我已保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
