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
  Input,
  InlineSpinner,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
} from "@playkit/ui"
import { Mail, Plus, Trash2, User } from "lucide-react"
import { useAction } from "@playkit/console/hooks"
import { formatDbDate } from "@/lib/date-utils"
import {
  addCategoryMaintainerAction,
  removeCategoryMaintainerAction,
} from "../_actions"
import type {
  CategoryMaintainerRow,
  TicketCategoryRow,
} from "../_types"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: TicketCategoryRow[]
  // 每个 category 一次性加载好的 maintainers
  maintainersByCategory: Record<string, CategoryMaintainerRow[]>
  initialCategoryId?: string
}

export function CategoryMaintainerDialog({
  open,
  onOpenChange,
  categories,
  maintainersByCategory,
  initialCategoryId,
}: Props) {
  const [selectedCategoryId, setSelectedCategoryId] = React.useState(
    initialCategoryId || categories[0]?.id || "",
  )
  const [email, setEmail] = React.useState("")
  const [name, setName] = React.useState("")

  React.useEffect(() => {
    if (open) {
      setSelectedCategoryId(initialCategoryId || categories[0]?.id || "")
      setEmail("")
      setName("")
    }
  }, [open, initialCategoryId, categories])

  const addAction = useAction(addCategoryMaintainerAction, {
    successToast: "已添加负责人",
    onSuccess: () => {
      setEmail("")
      setName("")
    },
  })

  const removeAction = useAction(removeCategoryMaintainerAction, {
    successToast: "已移除负责人",
  })

  const maintainers =
    (selectedCategoryId && maintainersByCategory[selectedCategoryId]) || []

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId)

  const submitAdd = () => {
    if (!selectedCategoryId || !email.trim()) return
    void addAction.run({
      categoryId: selectedCategoryId,
      userEmail: email.trim(),
      userName: name.trim() || null,
    })
  }

  const busy = addAction.isPending || removeAction.isPending

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>管理分类负责人</DialogTitle>
          <DialogDescription>
            为工单分类指定负责人。新工单将自动订阅该分类的所有负责人。
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="space-y-6">
            <div className="space-y-2">
              <Label>选择分类</Label>
              <Select
                value={selectedCategoryId}
                onValueChange={setSelectedCategoryId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="选择要管理的分类" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      <div className="flex items-center gap-2">
                        <span>{c.name}</span>
                        {c.description ? (
                          <span className="text-xs text-muted-foreground">
                            {c.description}
                          </span>
                        ) : null}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedCategoryId ? (
              <>
                <div className="space-y-3 rounded-lg border bg-muted/50 p-4">
                  <h4 className="text-sm font-medium">添加负责人</h4>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="maintainer-email">邮箱 *</Label>
                      <Input
                        id="maintainer-email"
                        type="email"
                        placeholder="user@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">
                        输入完整邮箱地址，系统将自动匹配用户。
                      </p>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="maintainer-name">姓名（可选）</Label>
                      <Input
                        id="maintainer-name"
                        placeholder="负责人姓名"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!email.trim() || addAction.isPending}
                    onClick={submitAdd}
                  >
                    {addAction.isPending ? (
                      <InlineSpinner size="sm" className="mr-2" />
                    ) : (
                      <Plus className="mr-2 h-4 w-4" />
                    )}
                    添加负责人
                  </Button>
                </div>

                <Separator />

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-medium">
                      当前负责人（{maintainers.length}）
                    </h4>
                    {selectedCategory ? (
                      <Badge variant="outline">{selectedCategory.name}</Badge>
                    ) : null}
                  </div>

                  {maintainers.length === 0 ? (
                    <div className="rounded-md border py-8 text-center text-sm text-muted-foreground">
                      <User className="mx-auto mb-2 h-8 w-8 opacity-50" />
                      该分类暂无负责人
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {maintainers.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between rounded-md border p-3"
                        >
                          <div className="flex items-center gap-3">
                            <Avatar>
                              <AvatarFallback>
                                {(m.userName || m.userEmail)
                                  .charAt(0)
                                  .toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <div className="text-sm font-medium">
                                {m.userName || m.userEmail}
                              </div>
                              {m.userName ? (
                                <div className="flex items-center text-xs text-muted-foreground">
                                  <Mail className="mr-1 h-3 w-3" />
                                  {m.userEmail}
                                </div>
                              ) : null}
                              <div className="mt-1 text-xs text-muted-foreground">
                                添加于 {formatDbDate(m.createdAt, "zh-CN")}
                              </div>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            disabled={removeAction.isPending}
                            onClick={() =>
                              removeAction.run({
                                categoryId: m.categoryId,
                                userId: m.userId,
                              })
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
