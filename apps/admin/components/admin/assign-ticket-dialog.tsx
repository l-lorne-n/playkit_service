"use client"

import { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Avatar, AvatarFallback, AvatarImage } from "@playkit/ui"
import { User, Mail } from "lucide-react"
import { TicketWithDetails, CategoryMaintainer } from "@playkit/db"

interface AssignTicketDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  ticket: TicketWithDetails
  onAssign: (assignedTo: string) => void
}

interface MaintainerOption {
  userId: string
  userEmail: string
  userName: string | null
  categoryName: string
}

export function AssignTicketDialog({ open, onOpenChange, ticket, onAssign }: AssignTicketDialogProps) {
  const [maintainers, setMaintainers] = useState<MaintainerOption[]>([])
  const [selectedMaintainer, setSelectedMaintainer] = useState<string>("")
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (open && ticket) {
      loadMaintainers()
    }
  }, [open, ticket])

  const loadMaintainers = async () => {
    setLoading(true)
    try {
      // 获取该分类的负责人
      const response = await fetch(`/api/admin/support/categories/${ticket.category_id}/maintainers`)
      if (response.ok) {
        const data = await response.json()
        setMaintainers(data.maintainers || [])
      }
    } catch (error) {
      console.error("Failed to load maintainers:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleAssign = () => {
    if (selectedMaintainer) {
      onAssign(selectedMaintainer)
      setSelectedMaintainer("")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>指派工单</DialogTitle>
          <DialogDescription>
            将工单指派给分类负责人处理
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* 工单信息 */}
          <div className="p-4 bg-gray-50 rounded-lg">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">工单号:</span>
                <Badge variant="outline">{ticket.ticket_number}</Badge>
              </div>
              <div>
                <span className="text-sm font-medium">标题:</span>
                <p className="text-sm text-gray-600 mt-1">{ticket.title}</p>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">分类:</span>
                <span className="text-sm">{ticket.category_name}</span>
              </div>
            </div>
          </div>

          {/* 负责人选择 */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">
              选择负责人
            </label>
            {loading ? (
              <div className="text-center py-4">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600 mx-auto"></div>
              </div>
            ) : maintainers.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <User className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">该分类暂无负责人</p>
                <p className="text-xs text-gray-400 mt-1">
                  请先在分类管理中添加负责人
                </p>
              </div>
            ) : (
              <Select value={selectedMaintainer} onValueChange={setSelectedMaintainer}>
                <SelectTrigger>
                  <SelectValue placeholder="请选择负责人" />
                </SelectTrigger>
                <SelectContent>
                  {maintainers.map((maintainer) => (
                    <SelectItem key={maintainer.userId} value={maintainer.userId}>
                      <div className="flex items-center space-x-2">
                        <Avatar className="h-6 w-6">
                          <AvatarFallback className="text-xs">
                            {maintainer.userName?.charAt(0) || maintainer.userEmail.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                          <span className="text-sm font-medium">
                            {maintainer.userName || maintainer.userEmail}
                          </span>
                          {maintainer.userName && (
                            <span className="text-xs text-gray-500">
                              {maintainer.userEmail}
                            </span>
                          )}
                        </div>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* 当前指派信息 */}
          {ticket.assigned_to && (
            <div className="p-3 bg-blue-50 rounded-lg">
              <div className="flex items-center space-x-2">
                <User className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-medium text-blue-900">
                  当前已指派给: {ticket.assigned_to}
                </span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button 
            variant="outline" 
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button 
            onClick={handleAssign}
            disabled={!selectedMaintainer || maintainers.length === 0}
          >
            指派
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}