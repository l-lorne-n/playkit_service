"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Switch } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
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
import {
  Loader2,
  Plus,
  Search,
  MoreHorizontal,
  Pencil,
  Trash2,
  Settings2,
  Shield,
  MessageSquare,
  Image,
  Mic,
  Box,
  RefreshCw,
  Heart,
  HeartOff,
  Activity,
  Layers,
} from "lucide-react"
import { toast } from "sonner"
import {
  ModelGroupFormDialog,
  ModelGroupFormData,
  defaultModelGroupFormData,
} from "./model-group-form-dialog"
import { ModelGroupTemplatesDialog, GroupTemplateInfo } from "./model-group-templates-dialog"

// Type definitions
interface ModelProviderGroupWithStats {
  id: string
  model_name: string
  model_type: "text" | "image" | "transcription" | "3d"
  description: string | null
  enable_failover: boolean
  max_failover_attempts: number
  failover_delay_ms: number
  is_active: boolean
  created_at: string
  updated_at: string
  deleted_at: string | null
  template_count: number
  total_weight: number
  healthy_count: number
  unhealthy_count: number
}

const MODEL_TYPE_CONFIG = {
  text: { icon: MessageSquare, label: "Text", color: "bg-blue-500/10 text-blue-500" },
  image: { icon: Image, label: "Image", color: "bg-purple-500/10 text-purple-500" },
  transcription: { icon: Mic, label: "Audio", color: "bg-green-500/10 text-green-500" },
  "3d": { icon: Box, label: "3D", color: "bg-orange-500/10 text-orange-500" },
}

// Weight distribution visualization
function WeightDistributionBar({
  totalWeight,
  healthyCount,
  unhealthyCount,
  templateCount,
}: {
  totalWeight: number
  healthyCount: number
  unhealthyCount: number
  templateCount: number
}) {
  if (templateCount === 0) {
    return <span className="text-xs text-muted-foreground">No providers</span>
  }

  const healthyPercent = templateCount > 0 ? (healthyCount / templateCount) * 100 : 0
  const unhealthyPercent = templateCount > 0 ? (unhealthyCount / templateCount) * 100 : 0

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden flex">
        <div
          className="h-full bg-green-500 transition-all"
          style={{ width: `${healthyPercent}%` }}
        />
        <div
          className="h-full bg-red-500 transition-all"
          style={{ width: `${unhealthyPercent}%` }}
        />
      </div>
      <span className="text-xs text-muted-foreground whitespace-nowrap">
        {healthyCount}/{templateCount} healthy
      </span>
    </div>
  )
}

// Health status badge
function HealthStatusBadge({
  healthyCount,
  unhealthyCount,
  templateCount,
}: {
  healthyCount: number
  unhealthyCount: number
  templateCount: number
}) {
  if (templateCount === 0) {
    return <Badge variant="secondary">Empty</Badge>
  }

  const healthPercent = (healthyCount / templateCount) * 100

  if (healthPercent === 100) {
    return (
      <Badge variant="default" className="bg-green-500/10 text-green-500 hover:bg-green-500/20">
        <Heart className="h-3 w-3 mr-1" />
        100%
      </Badge>
    )
  } else if (healthPercent >= 50) {
    return (
      <Badge variant="default" className="bg-yellow-500/10 text-yellow-500 hover:bg-yellow-500/20">
        <Activity className="h-3 w-3 mr-1" />
        {Math.round(healthPercent)}%
      </Badge>
    )
  } else {
    return (
      <Badge variant="destructive" className="bg-red-500/10 text-red-500 hover:bg-red-500/20">
        <HeartOff className="h-3 w-3 mr-1" />
        {Math.round(healthPercent)}%
      </Badge>
    )
  }
}

export function ModelGroupsManagement() {
  // State
  const [groups, setGroups] = useState<ModelProviderGroupWithStats[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState<string>("all")
  const [statusFilter, setStatusFilter] = useState<string>("all")

  // Form dialog state
  const [formDialogOpen, setFormDialogOpen] = useState(false)
  const [formMode, setFormMode] = useState<"create" | "edit">("create")
  const [formData, setFormData] = useState<ModelGroupFormData>(defaultModelGroupFormData)
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Templates dialog state
  const [templatesDialogOpen, setTemplatesDialogOpen] = useState(false)
  const [selectedGroup, setSelectedGroup] = useState<ModelProviderGroupWithStats | null>(null)
  const [groupTemplates, setGroupTemplates] = useState<GroupTemplateInfo[]>([])

  // Delete dialog state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [groupToDelete, setGroupToDelete] = useState<ModelProviderGroupWithStats | null>(null)

  // Fetch groups
  const fetchGroups = useCallback(async () => {
    try {
      const params = new URLSearchParams()
      if (typeFilter !== "all") params.set("modelType", typeFilter)
      if (statusFilter !== "all") params.set("isActive", statusFilter)

      const res = await fetch(`/api/admin/model-groups?${params}`)
      if (res.ok) {
        const data = await res.json()
        setGroups(data)
      } else {
        throw new Error("Failed to fetch groups")
      }
    } catch (error) {
      console.error("Failed to fetch groups:", error)
      toast.error("Failed to load model groups")
    } finally {
      setLoading(false)
    }
  }, [typeFilter, statusFilter])

  useEffect(() => {
    fetchGroups()
  }, [fetchGroups])

  // Filter groups by search
  const filteredGroups = groups.filter((group) =>
    group.model_name.toLowerCase().includes(search.toLowerCase()) ||
    group.description?.toLowerCase().includes(search.toLowerCase())
  )

  // Create/Edit group
  const handleSubmitForm = async () => {
    setSubmitting(true)
    try {
      const url = formMode === "create"
        ? "/api/admin/model-groups"
        : `/api/admin/model-groups/${editingGroupId}`

      const res = await fetch(url, {
        method: formMode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelName: formData.modelName,
          modelType: formData.modelType,
          description: formData.description || null,
          enableFailover: formData.enableFailover,
          maxFailoverAttempts: formData.maxFailoverAttempts,
          failoverDelayMs: formData.failoverDelayMs,
          isActive: formData.isActive,
        }),
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || "Operation failed")
      }

      toast.success(formMode === "create" ? "Group created" : "Group updated")
      setFormDialogOpen(false)
      setFormData(defaultModelGroupFormData)
      setEditingGroupId(null)
      fetchGroups()
    } catch (error) {
      console.error("Failed to save group:", error)
      toast.error(error instanceof Error ? error.message : "Operation failed")
    } finally {
      setSubmitting(false)
    }
  }

  // Open edit dialog
  const handleEdit = (group: ModelProviderGroupWithStats) => {
    setFormMode("edit")
    setEditingGroupId(group.id)
    setFormData({
      modelName: group.model_name,
      modelType: group.model_type,
      description: group.description || "",
      enableFailover: group.enable_failover,
      maxFailoverAttempts: group.max_failover_attempts,
      failoverDelayMs: group.failover_delay_ms,
      isActive: group.is_active,
    })
    setFormDialogOpen(true)
  }

  // Open templates dialog
  const handleManageTemplates = async (group: ModelProviderGroupWithStats) => {
    setSelectedGroup(group)
    try {
      const res = await fetch(`/api/admin/model-groups/${group.id}`)
      if (res.ok) {
        const data = await res.json()
        setGroupTemplates(data.templates || [])
        setTemplatesDialogOpen(true)
      } else {
        throw new Error("Failed to fetch group details")
      }
    } catch (error) {
      console.error("Failed to fetch group templates:", error)
      toast.error("Failed to load templates")
    }
  }

  // Refresh templates
  const handleRefreshTemplates = async () => {
    if (!selectedGroup) return
    try {
      const res = await fetch(`/api/admin/model-groups/${selectedGroup.id}`)
      if (res.ok) {
        const data = await res.json()
        setGroupTemplates(data.templates || [])
        fetchGroups() // Also refresh the main list
      }
    } catch (error) {
      console.error("Failed to refresh templates:", error)
    }
  }

  // Toggle active status
  const handleToggleActive = async (group: ModelProviderGroupWithStats) => {
    try {
      const res = await fetch(`/api/admin/model-groups/${group.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !group.is_active }),
      })

      if (!res.ok) throw new Error("Failed to update status")

      toast.success(`Group ${group.is_active ? "deactivated" : "activated"}`)
      fetchGroups()
    } catch (error) {
      console.error("Failed to toggle status:", error)
      toast.error("Failed to update status")
    }
  }

  // Delete group
  const handleDelete = async () => {
    if (!groupToDelete) return

    try {
      const res = await fetch(`/api/admin/model-groups/${groupToDelete.id}`, {
        method: "DELETE",
      })

      if (!res.ok) throw new Error("Failed to delete group")

      toast.success("Group deleted")
      setDeleteDialogOpen(false)
      setGroupToDelete(null)
      fetchGroups()
    } catch (error) {
      console.error("Failed to delete group:", error)
      toast.error("Failed to delete group")
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Layers className="h-6 w-6" />
            Model Provider Groups
          </h2>
          <p className="text-muted-foreground">
            Manage multi-provider configurations for AI models
          </p>
        </div>
        <Button onClick={() => {
          setFormMode("create")
          setFormData(defaultModelGroupFormData)
          setEditingGroupId(null)
          setFormDialogOpen(true)
        }}>
          <Plus className="h-4 w-4 mr-2" />
          Create Group
        </Button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search groups..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-[150px]">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="text">Text</SelectItem>
            <SelectItem value="image">Image</SelectItem>
            <SelectItem value="transcription">Transcription</SelectItem>
            <SelectItem value="3d">3D</SelectItem>
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[150px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="true">Active</SelectItem>
            <SelectItem value="false">Inactive</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" size="icon" onClick={() => fetchGroups()}>
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {/* Table */}
      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Providers</TableHead>
              <TableHead>Health</TableHead>
              <TableHead>Failover</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[80px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                </TableCell>
              </TableRow>
            ) : filteredGroups.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                  {search ? "No groups match your search" : "No provider groups created yet"}
                </TableCell>
              </TableRow>
            ) : (
              filteredGroups.map((group) => {
                const typeConfig = MODEL_TYPE_CONFIG[group.model_type]
                const TypeIcon = typeConfig.icon

                return (
                  <TableRow key={group.id}>
                    <TableCell>
                      <div className="space-y-1">
                        <div className="font-medium">{group.model_name}</div>
                        {group.description && (
                          <div className="text-xs text-muted-foreground line-clamp-1">
                            {group.description}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className={typeConfig.color}>
                        <TypeIcon className="h-3 w-3 mr-1" />
                        {typeConfig.label}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <Badge variant="outline">{group.template_count} providers</Badge>
                        <WeightDistributionBar
                          totalWeight={group.total_weight}
                          healthyCount={group.healthy_count}
                          unhealthyCount={group.unhealthy_count}
                          templateCount={group.template_count}
                        />
                      </div>
                    </TableCell>
                    <TableCell>
                      <HealthStatusBadge
                        healthyCount={group.healthy_count}
                        unhealthyCount={group.unhealthy_count}
                        templateCount={group.template_count}
                      />
                    </TableCell>
                    <TableCell>
                      {group.enable_failover ? (
                        <div className="flex items-center gap-1.5">
                          <Shield className="h-4 w-4 text-green-500" />
                          <span className="text-xs text-muted-foreground">
                            {group.max_failover_attempts}x
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Disabled</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={group.is_active}
                        onCheckedChange={() => handleToggleActive(group)}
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
                          <DropdownMenuItem onClick={() => handleManageTemplates(group)}>
                            <Settings2 className="h-4 w-4 mr-2" />
                            Manage Providers
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleEdit(group)}>
                            <Pencil className="h-4 w-4 mr-2" />
                            Edit Group
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive"
                            onClick={() => {
                              setGroupToDelete(group)
                              setDeleteDialogOpen(true)
                            }}
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Form Dialog */}
      <ModelGroupFormDialog
        mode={formMode}
        open={formDialogOpen}
        onOpenChange={setFormDialogOpen}
        formData={formData}
        setFormData={setFormData}
        onSubmit={handleSubmitForm}
        submitting={submitting}
      />

      {/* Templates Dialog */}
      {selectedGroup && (
        <ModelGroupTemplatesDialog
          open={templatesDialogOpen}
          onOpenChange={setTemplatesDialogOpen}
          groupId={selectedGroup.id}
          groupName={selectedGroup.model_name}
          modelType={selectedGroup.model_type}
          templates={groupTemplates}
          onRefresh={handleRefreshTemplates}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Provider Group?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{groupToDelete?.model_name}"?
              Associated templates will be unlinked but not deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
