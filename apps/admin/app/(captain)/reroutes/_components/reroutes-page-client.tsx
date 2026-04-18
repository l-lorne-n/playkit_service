"use client"

import * as React from "react"
import { Edit2, Plus, Power, Trash2 } from "lucide-react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Label,
  Switch,
  Textarea,
} from "@playkit/ui"
import type { Roles } from "@playkit/auth/types"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  FormDialog,
  PageToolbar,
} from "@playkit/console/components"
import { formatDbTimestamp } from "@/lib/date-utils"
import {
  CreateRerouteSchema,
  UpdateRerouteSchema,
  type CreateRerouteInput,
  type UpdateRerouteInput,
} from "../_schemas"
import type {
  AvailableModel,
  RerouteRow,
  RerouteStats,
} from "../_types"
import {
  createRerouteAction,
  deleteRerouteAction,
  toggleRerouteAction,
  updateRerouteAction,
} from "../_actions"

type Props = {
  rows: RerouteRow[]
  stats: RerouteStats
  availableModels: AvailableModel[]
  viewerRole: Roles
}

type CreateFormValues = CreateRerouteInput
type UpdateFormValues = UpdateRerouteInput

function ModelNameField({
  label,
  value,
  onChange,
  suggestions,
  placeholder,
  excludeModelName,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  suggestions: AvailableModel[]
  placeholder?: string
  excludeModelName?: string
}) {
  const listId = React.useId()
  const filtered = React.useMemo(
    () =>
      suggestions
        .filter((m) => m.modelName !== excludeModelName)
        .slice(0, 200),
    [suggestions, excludeModelName],
  )
  return (
    <FormItem>
      <FormLabel>{label}</FormLabel>
      <FormControl>
        <Input
          list={listId}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
        />
      </FormControl>
      <datalist id={listId}>
        {filtered.map((m) => (
          <option key={m.modelName} value={m.modelName}>
            {m.modelType}
          </option>
        ))}
      </datalist>
      <FormMessage />
    </FormItem>
  )
}

export function ReroutesPageClient({
  rows,
  stats,
  availableModels,
}: Props) {
  const [search, setSearch] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "active" | "inactive"
  >("all")

  const [createOpen, setCreateOpen] = React.useState(false)
  const [editTarget, setEditTarget] = React.useState<RerouteRow | null>(null)
  const [toggleTarget, setToggleTarget] = React.useState<RerouteRow | null>(
    null,
  )
  const [deleteTarget, setDeleteTarget] = React.useState<RerouteRow | null>(
    null,
  )

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((row) => {
      if (statusFilter === "active" && !row.isActive) return false
      if (statusFilter === "inactive" && row.isActive) return false
      if (!q) return true
      return (
        row.sourceModelName.toLowerCase().includes(q) ||
        row.targetModelName.toLowerCase().includes(q) ||
        (row.reason?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [rows, search, statusFilter])

  const columns: DataTableColumn<RerouteRow>[] = [
    {
      key: "mapping",
      header: "映射",
      cell: (row) => (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-mono font-semibold">
              {row.sourceModelName}
            </span>
            <span className="text-muted-foreground">→</span>
            <span className="font-mono font-semibold text-primary">
              {row.targetModelName}
            </span>
          </div>
          {row.reason ? (
            <span className="line-clamp-1 text-xs text-muted-foreground">
              {row.reason}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "type",
      header: "类型",
      width: "140px",
      cell: (row) => (
        <Badge variant="outline" className="font-mono text-xs">
          {row.rerouteType}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "状态",
      width: "100px",
      cell: (row) =>
        row.isActive ? (
          <Badge>激活</Badge>
        ) : (
          <Badge variant="secondary">未激活</Badge>
        ),
    },
    {
      key: "createdAt",
      header: "创建时间",
      width: "180px",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {formatDbTimestamp(row.createdAt, "zh-CN")}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      width: "160px",
      align: "right",
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            title={row.isActive ? "停用" : "启用"}
            onClick={(e) => {
              e.stopPropagation()
              setToggleTarget(row)
            }}
          >
            <Power
              className={
                row.isActive
                  ? "h-4 w-4 text-green-600"
                  : "h-4 w-4 text-muted-foreground"
              }
            />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="编辑"
            onClick={(e) => {
              e.stopPropagation()
              setEditTarget(row)
            }}
          >
            <Edit2 className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="删除"
            onClick={(e) => {
              e.stopPropagation()
              setDeleteTarget(row)
            }}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-semibold tabular-nums">
              {stats.totalReroutes}
            </div>
            <p className="text-sm text-muted-foreground">规则总数</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-semibold tabular-nums text-green-600">
              {stats.activeReroutes}
            </div>
            <p className="text-sm text-muted-foreground">激活中</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-semibold tabular-nums text-muted-foreground">
              {stats.inactiveReroutes}
            </div>
            <p className="text-sm text-muted-foreground">已停用</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>模型重路由</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <PageToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="按源模型、目标模型、原因搜索……"
            right={
              <Button
                size="sm"
                onClick={() => setCreateOpen(true)}
                className="gap-1"
              >
                <Plus className="h-4 w-4" />
                新增规则
              </Button>
            }
          >
            <div className="flex items-center gap-1 rounded-md border bg-muted/40 p-0.5">
              {(
                [
                  { value: "all", label: "全部" },
                  { value: "active", label: "激活" },
                  { value: "inactive", label: "停用" },
                ] as const
              ).map((opt) => (
                <Button
                  key={opt.value}
                  variant={statusFilter === opt.value ? "secondary" : "ghost"}
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => setStatusFilter(opt.value)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </PageToolbar>

          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(r) => r.id}
            emptyTitle="暂无重路由规则"
            emptyDescription="点击“新增规则”配置首条模型映射。"
          />
        </CardContent>
      </Card>

      <FormDialog<CreateFormValues, RerouteRow>
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="创建重路由规则"
        description="将指定源模型的请求自动路由到目标模型"
        schema={CreateRerouteSchema}
        defaultValues={{
          sourceModelName: "",
          targetModelName: "",
          reason: "",
          isActive: true,
        }}
        action={createRerouteAction}
        submitLabel="创建"
        successToast="重路由规则已创建"
      >
        {(form) => {
          const source = form.watch("sourceModelName")
          return (
            <div className="space-y-4">
              <FormField
                control={form.control}
                name="sourceModelName"
                render={({ field }) => (
                  <ModelNameField
                    label="源模型名称"
                    value={field.value}
                    onChange={field.onChange}
                    suggestions={availableModels}
                    placeholder="客户端请求的模型名，例如 gpt-4o"
                  />
                )}
              />
              <FormField
                control={form.control}
                name="targetModelName"
                render={({ field }) => (
                  <ModelNameField
                    label="目标模型名称"
                    value={field.value}
                    onChange={field.onChange}
                    suggestions={availableModels}
                    placeholder="实际调用的模型名"
                    excludeModelName={source}
                  />
                )}
              />
              <FormField
                control={form.control}
                name="reason"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>原因说明（可选）</FormLabel>
                    <FormControl>
                      <Textarea
                        rows={3}
                        placeholder="例如：供应商质量下降，临时切换到备用模型"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="isActive"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between rounded-md border p-3">
                    <div className="space-y-0.5">
                      <Label>立即激活</Label>
                      <p className="text-xs text-muted-foreground">
                        关闭后规则创建为草稿状态
                      </p>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
            </div>
          )
        }}
      </FormDialog>

      {editTarget ? (
        <FormDialog<UpdateFormValues, RerouteRow>
          open
          onOpenChange={(o) => !o && setEditTarget(null)}
          title="编辑重路由规则"
          schema={UpdateRerouteSchema}
          defaultValues={{
            rerouteId: editTarget.id,
            sourceModelName: editTarget.sourceModelName,
            targetModelName: editTarget.targetModelName,
            reason: editTarget.reason ?? "",
            isActive: editTarget.isActive,
          }}
          action={updateRerouteAction}
          submitLabel="保存"
          successToast="规则已更新"
          onSuccess={() => setEditTarget(null)}
        >
          {(form) => {
            const source = form.watch("sourceModelName")
            return (
              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="sourceModelName"
                  render={({ field }) => (
                    <ModelNameField
                      label="源模型名称"
                      value={field.value}
                      onChange={field.onChange}
                      suggestions={availableModels}
                    />
                  )}
                />
                <FormField
                  control={form.control}
                  name="targetModelName"
                  render={({ field }) => (
                    <ModelNameField
                      label="目标模型名称"
                      value={field.value}
                      onChange={field.onChange}
                      suggestions={availableModels}
                      excludeModelName={source}
                    />
                  )}
                />
                <FormField
                  control={form.control}
                  name="reason"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>原因说明（可选）</FormLabel>
                      <FormControl>
                        <Textarea rows={3} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="isActive"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-md border p-3">
                      <Label>激活状态</Label>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>
            )
          }}
        </FormDialog>
      ) : null}

      {toggleTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setToggleTarget(null)}
          title={toggleTarget.isActive ? "停用规则" : "启用规则"}
          variant={toggleTarget.isActive ? "destructive" : "default"}
          description={
            <p>
              确定要{toggleTarget.isActive ? "停用" : "启用"}规则{" "}
              <strong className="font-mono">
                {toggleTarget.sourceModelName} → {toggleTarget.targetModelName}
              </strong>{" "}
              吗？
            </p>
          }
          confirmLabel={toggleTarget.isActive ? "停用" : "启用"}
          action={() =>
            toggleRerouteAction({ rerouteId: toggleTarget.id })
          }
          successToast={toggleTarget.isActive ? "规则已停用" : "规则已启用"}
          onSuccess={() => setToggleTarget(null)}
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          title="删除重路由规则"
          variant="destructive"
          description={
            <p>
              此操作不可撤销。将永久删除规则{" "}
              <strong className="font-mono">
                {deleteTarget.sourceModelName} → {deleteTarget.targetModelName}
              </strong>
              。
            </p>
          }
          confirmLabel="确认删除"
          action={() =>
            deleteRerouteAction({ rerouteId: deleteTarget.id })
          }
          successToast="规则已删除"
          onSuccess={() => setDeleteTarget(null)}
        />
      ) : null}
    </div>
  )
}
