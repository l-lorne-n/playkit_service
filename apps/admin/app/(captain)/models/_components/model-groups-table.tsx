"use client"

import * as React from "react"
import type { Roles } from "@playkit/auth"
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui"
import {
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { MODEL_TYPE_LABEL, type ModelGroupRow, type ModelType } from "../_types"
import { toggleModelGroupActiveAction } from "../_actions"
import {
  HealthDistributionBar,
  HealthStatusBadge,
} from "./health-indicators"
import { ModelIcon } from "@/components/shared/model-icon"

type Props = {
  groups: ModelGroupRow[]
  viewerRole: Roles
  onManageProviders: (group: ModelGroupRow) => void
  onEditGroup: (group: ModelGroupRow) => void
  onDeactivateGroup: (group: ModelGroupRow) => void
  onCreateGroup: () => void
}

export function ModelGroupsTable({
  groups,
  viewerRole,
  onManageProviders,
  onEditGroup,
  onDeactivateGroup,
  onCreateGroup,
}: Props) {
  const [search, setSearch] = React.useState("")
  const [typeFilter, setTypeFilter] = React.useState<string>("all")

  const filtered = React.useMemo(() => {
    let result = groups
    if (search) {
      const q = search.toLowerCase()
      result = result.filter(
        (g) =>
          g.modelName.toLowerCase().includes(q) ||
          (g.description ?? "").toLowerCase().includes(q),
      )
    }
    if (typeFilter !== "all") {
      result = result.filter((g) => g.modelType === typeFilter)
    }
    return result
  }, [groups, search, typeFilter])

  const handleToggleVisibility = async (group: ModelGroupRow) => {
    const r = await toggleModelGroupActiveAction({
      groupId: group.groupId,
      isActive: !group.isVisible,
    })
    if (r.ok) {
      toast.success(group.isVisible ? "已隐藏" : "已设为可见")
    } else {
      toast.error("操作失败")
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="搜索模型名/描述…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-64 pl-8"
            />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部类型</SelectItem>
              {Object.entries(MODEL_TYPE_LABEL).map(([v, label]) => (
                <SelectItem key={v} value={v}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={onCreateGroup} size="sm">
          <Plus className="mr-1 h-4 w-4" />
          创建模型组
        </Button>
      </div>

      <div className="rounded-md border overflow-hidden">
        <Table className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[40%]">模型</TableHead>
              <TableHead className="w-[10%]">类型</TableHead>
              <TableHead className="w-[14%]">Providers</TableHead>
              <TableHead className="w-[8%]">健康度</TableHead>
              <TableHead className="w-[12%]">故障转移</TableHead>
              <TableHead className="w-[8%]">可见</TableHead>
              <TableHead className="w-[8%]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                  {search || typeFilter !== "all" ? "未找到匹配的模型组" : "暂无模型组"}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((g) => (
                <TableRow key={g.groupId}>
                  <TableCell className="overflow-hidden">
                    <div className="flex items-center gap-2 min-w-0">
                      <ModelIcon
                        icon={g.icon}
                        modelName={g.modelName}
                        className="h-6 w-6 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-medium">{g.modelName}</span>
                          {g.requiresUnlock && (
                            <Badge variant="outline" className="text-xs">
                              付费
                            </Badge>
                          )}
                        </div>
                        {g.description && (
                          <p className="truncate text-xs text-muted-foreground">
                            {g.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {MODEL_TYPE_LABEL[g.modelType as ModelType] ?? g.modelType}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      <span className="text-sm">{g.providerCount} 个</span>
                      <HealthDistributionBar
                        healthy={g.healthyCount}
                        unhealthy={g.unhealthyCount}
                      />
                    </div>
                  </TableCell>
                  <TableCell>
                    <HealthStatusBadge
                      healthy={g.healthyCount}
                      total={g.providerCount}
                    />
                  </TableCell>
                  <TableCell>
                    {g.enableFailover ? (
                      <Badge variant="default">
                        重试 {g.maxFailoverAttempts}
                      </Badge>
                    ) : (
                      <Badge variant="outline">未启用</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={g.isVisible}
                      onCheckedChange={() => handleToggleVisibility(g)}
                      aria-label={g.isVisible ? "隐藏" : "显示"}
                    />
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => onManageProviders(g)}>
                          <Settings2 className="mr-2 h-4 w-4" />
                          管理 Providers
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onEditGroup(g)}>
                          <Pencil className="mr-2 h-4 w-4" />
                          编辑
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => onDeactivateGroup(g)}
                          className="text-destructive"
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          停用
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
