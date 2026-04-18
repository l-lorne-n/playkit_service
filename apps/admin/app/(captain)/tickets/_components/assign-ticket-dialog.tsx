"use client"

import * as React from "react"
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  InlineSpinner,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui"
import { User } from "lucide-react"
import { useAction } from "@playkit/console/hooks"
import { assignTicketAction } from "../_actions"
import type { CategoryMaintainerRow, TicketRow, UserMap } from "../_types"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  ticket: TicketRow
  maintainers: CategoryMaintainerRow[]
  userMap?: UserMap
}

export function AssignTicketDialog({
  open,
  onOpenChange,
  ticket,
  maintainers,
  userMap = {},
}: Props) {
  const [assignee, setAssignee] = React.useState<string>("")

  React.useEffect(() => {
    if (open) setAssignee("")
  }, [open])

  const action = useAction(assignTicketAction, {
    successToast: "指派成功",
    onSuccess: () => onOpenChange(false),
  })

  const submit = () => {
    if (!assignee) return
    void action.run({ ticketId: ticket.id, assignedTo: assignee })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !action.isPending && onOpenChange(o)}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>指派工单</DialogTitle>
          <DialogDescription>将工单指派给该分类的负责人。</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="space-y-4">
            <div className="rounded-md border bg-muted/50 p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">工单号</span>
                <Badge variant="outline">{ticket.ticketNumber}</Badge>
              </div>
              <div className="mt-2 text-sm font-medium">{ticket.title}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                分类：{ticket.categoryName ?? "—"}
              </div>
              {ticket.assignedTo ? (
                <div className="mt-2 text-xs text-muted-foreground">
                  当前指派：{userMap[ticket.assignedTo]?.name ?? ticket.assignedTo}
                </div>
              ) : null}
            </div>

            {maintainers.length === 0 ? (
              <div className="rounded-md border py-8 text-center text-sm text-muted-foreground">
                <User className="mx-auto mb-2 h-8 w-8 opacity-50" />
                该分类暂无负责人，请先在「管理负责人」中添加。
              </div>
            ) : (
              <Select value={assignee} onValueChange={setAssignee}>
                <SelectTrigger>
                  <SelectValue placeholder="请选择负责人" />
                </SelectTrigger>
                <SelectContent>
                  {maintainers.map((m) => (
                    <SelectItem key={m.userId} value={m.userId}>
                      <div className="flex items-center gap-2">
                        <Avatar className="h-6 w-6">
                          <AvatarFallback className="text-xs">
                            {(m.userName || m.userEmail)
                              .charAt(0)
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                          <span className="text-sm font-medium">
                            {m.userName || m.userEmail}
                          </span>
                          {m.userName ? (
                            <span className="text-xs text-muted-foreground">
                              {m.userEmail}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={action.isPending}
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            disabled={!assignee || action.isPending || maintainers.length === 0}
            onClick={submit}
          >
            {action.isPending ? (
              <InlineSpinner size="sm" className="mr-2" />
            ) : null}
            指派
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
