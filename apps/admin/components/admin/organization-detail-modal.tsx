"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@playkit/ui"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Avatar, AvatarFallback, AvatarImage } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { ScrollArea } from "@playkit/ui"
import { Separator } from "@playkit/ui"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui"
import {
  Building2,
  Users,
  Gamepad2,
  Wallet,
  DollarSign,
  RefreshCw,
  Save,
  Plus,
  Minus,
  AlertTriangle,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { ConfirmDialog } from "@playkit/console/components"
import { UserChip } from "@/components/shared/user-chip"
import {
  setOrgMaxOverdraft,
  adjustOrgWallet,
  getOrganizationDetailAction,
  getOrganizationWalletAction,
  updateOrganizationAction,
  removeOrgMemberAction,
} from "@/app/(captain)/organizations/_actions"

interface OrganizationMember {
  userId: string
  email: string | null
  firstName: string | null
  lastName: string | null
  imageUrl: string | null
  role: string
  createdAt: number
}

interface OrganizationGame {
  id: string
  name: string
  description: string | null
  icon: string | null
  createdAt: string
  createdBy: string
}

interface OrganizationWallet {
  id: string
  balance: number
  maxOverdraft: number
  totalRecharged: number
  totalConsumed: number
  isActive: boolean
}

interface OrganizationDetail {
  id: string
  name: string
  slug: string | null
  imageUrl: string | null
  createdAt: number
  wallet: OrganizationWallet | null
  members: OrganizationMember[]
  games: OrganizationGame[]
  gamesCount: number
  membersCount: number
}

interface Transaction {
  id: string
  transaction_type: string
  amount_usd: string
  amount_display: string
  balance_after_usd: string
  description: string | null
  created_at: string
}

interface OrganizationDetailModalProps {
  orgId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onClose: () => void
  onUpdated: () => void
}

export function OrganizationDetailModal({
  orgId,
  open,
  onOpenChange,
  onClose,
  onUpdated
}: OrganizationDetailModalProps) {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [org, setOrg] = useState<OrganizationDetail | null>(null)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [loadingTransactions, setLoadingTransactions] = useState(false)

  // Form states
  const [maxOverdraft, setMaxOverdraft] = useState("")
  const [adjustAction, setAdjustAction] = useState<"recharge" | "deduct">("recharge")
  const [adjustAmount, setAdjustAmount] = useState("")
  const [adjustReason, setAdjustReason] = useState("")
  const [adjusting, setAdjusting] = useState(false)

  // 组织资料编辑
  const [editName, setEditName] = useState("")
  const [editSlug, setEditSlug] = useState("")
  const [savingOrg, setSavingOrg] = useState(false)

  // 成员移除
  const [memberToRemove, setMemberToRemove] =
    useState<OrganizationMember | null>(null)

  useEffect(() => {
    if (orgId && open) {
      fetchOrgDetail()
    }
  }, [orgId, open])

  const fetchOrgDetail = async () => {
    if (!orgId) return

    setLoading(true)
    try {
      const result = await getOrganizationDetailAction(orgId)
      if (!result.ok) {
        toast.error(result.message)
        return
      }
      setOrg(result.data)
      setMaxOverdraft(result.data.wallet?.maxOverdraft?.toString() || "10")
      setEditName(result.data.name)
      setEditSlug(result.data.slug ?? "")
    } catch (error) {
      console.error("Failed to fetch organization:", error)
      toast.error("加载组织详情失败")
    } finally {
      setLoading(false)
    }
  }

  const fetchTransactions = async () => {
    if (!orgId) return

    setLoadingTransactions(true)
    try {
      const result = await getOrganizationWalletAction(orgId, 50)
      if (!result.ok) {
        toast.error(result.message)
        return
      }
      setTransactions(result.data.transactions || [])
    } catch (error) {
      console.error("Failed to fetch transactions:", error)
      toast.error("加载交易记录失败")
    } finally {
      setLoadingTransactions(false)
    }
  }

  const handleSaveMaxOverdraft = async () => {
    if (!orgId) return

    const overdraftValue = parseFloat(maxOverdraft)
    if (isNaN(overdraftValue) || overdraftValue < 0) {
      toast.error("无效的透支额度")
      return
    }

    setSaving(true)
    try {
      // 走已审计的 server action（替代旧的 PUT /api/admin/organizations/[orgId]）
      const result = await setOrgMaxOverdraft({
        orgId,
        maxOverdraftUsd: overdraftValue,
      })

      if (!result.ok) {
        toast.error(result.message)
        return
      }

      toast.success("最大透支额度已更新")
      fetchOrgDetail()
      onUpdated()
    } catch (error) {
      console.error("Failed to update max overdraft:", error)
      toast.error(error instanceof Error ? error.message : "更新失败")
    } finally {
      setSaving(false)
    }
  }

  const handleAdjustBalance = async () => {
    if (!orgId) return

    const amount = parseFloat(adjustAmount)
    if (isNaN(amount) || amount <= 0) {
      toast.error("无效金额")
      return
    }

    if (!adjustReason.trim()) {
      toast.error("请填写原因")
      return
    }

    setAdjusting(true)
    try {
      // 走已审计的 server action（替代旧的 POST /api/admin/organizations/[orgId]/wallet）
      const result = await adjustOrgWallet({
        orgId,
        operation: adjustAction === "recharge" ? "add" : "subtract",
        amount,
        reason: adjustReason.trim(),
      })

      if (!result.ok) {
        toast.error(result.message)
        return
      }

      toast.success(`余额${adjustAction === "recharge" ? "充值" : "扣减"}成功`)
      setAdjustAmount("")
      setAdjustReason("")
      fetchOrgDetail()
      fetchTransactions()
      onUpdated()
    } catch (error) {
      console.error("Failed to adjust balance:", error)
      toast.error(error instanceof Error ? error.message : "余额调整失败")
    } finally {
      setAdjusting(false)
    }
  }

  const handleSaveOrg = async () => {
    if (!orgId) return
    if (!editName.trim()) {
      toast.error("组织名称不能为空")
      return
    }

    setSavingOrg(true)
    try {
      const result = await updateOrganizationAction({
        orgId,
        name: editName.trim(),
        slug: editSlug.trim() || undefined,
      })
      if (!result.ok) {
        toast.error(result.message)
        return
      }
      toast.success("组织资料已更新")
      fetchOrgDetail()
      onUpdated()
    } catch (error) {
      console.error("Failed to update organization:", error)
      toast.error(error instanceof Error ? error.message : "更新失败")
    } finally {
      setSavingOrg(false)
    }
  }

  const formatDate = (timestamp: number | string) => {
    const date = typeof timestamp === "number"
      ? new Date(timestamp)
      : new Date(timestamp)
    return date.toLocaleDateString("zh-CN", {
      year: "numeric",
      month: "short",
      day: "numeric"
    })
  }

  const getMemberName = (member: OrganizationMember) => {
    if (member.firstName || member.lastName) {
      return `${member.firstName || ""} ${member.lastName || ""}`.trim()
    }
    return member.email || member.userId
  }

  if (!orgId) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-3">
            {org?.imageUrl ? (
              <Avatar className="h-12 w-12">
                <AvatarImage src={org.imageUrl} alt={org.name} />
                <AvatarFallback>{org.name.charAt(0)}</AvatarFallback>
              </Avatar>
            ) : (
              <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
                <Building2 className="h-6 w-6 text-primary" />
              </div>
            )}
            <div>
              <DialogTitle className="text-xl">{org?.name || "加载中……"}</DialogTitle>
              <DialogDescription>
                {org?.slug ? `/${org.slug}` : "组织管理"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : org ? (
          <Tabs defaultValue="overview" className="flex-1 overflow-hidden flex flex-col">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="overview">概览</TabsTrigger>
              <TabsTrigger value="members">成员 ({org.membersCount})</TabsTrigger>
              <TabsTrigger value="games">游戏 ({org.gamesCount})</TabsTrigger>
              <TabsTrigger value="wallet" onClick={() => fetchTransactions()}>钱包</TabsTrigger>
            </TabsList>

            <ScrollArea className="flex-1 mt-4">
              {/* Overview Tab */}
              <TabsContent value="overview" className="space-y-4 pr-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Building2 className="h-4 w-4" />
                      组织资料
                    </CardTitle>
                    <CardDescription>名称与 slug 直接同步至 Clerk</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>名称</Label>
                        <Input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="组织名称"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Slug</Label>
                        <Input
                          value={editSlug}
                          onChange={(e) => setEditSlug(e.target.value)}
                          placeholder="my-org"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        onClick={handleSaveOrg}
                        disabled={
                          savingOrg ||
                          (editName.trim() === org.name &&
                            editSlug.trim() === (org.slug ?? ""))
                        }
                      >
                        {savingOrg ? (
                          <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4" />
                        )}
                        <span className="ml-2">保存资料</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Wallet className="h-4 w-4" />
                      钱包概览
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label className="text-muted-foreground">当前余额</Label>
                        <div className="text-2xl font-bold">
                          ${org.wallet?.balance.toFixed(2) || "0.00"}
                        </div>
                      </div>
                      <div>
                        <Label className="text-muted-foreground">钱包状态</Label>
                        <div>
                          <Badge variant={org.wallet?.isActive ? "default" : "destructive"}>
                            {org.wallet?.isActive ? "活跃" : "已暂停"}
                          </Badge>
                        </div>
                      </div>
                      <div>
                        <Label className="text-muted-foreground">累计充值</Label>
                        <div className="text-lg text-green-600">
                          +${org.wallet?.totalRecharged.toFixed(2) || "0.00"}
                        </div>
                      </div>
                      <div>
                        <Label className="text-muted-foreground">累计消费</Label>
                        <div className="text-lg text-red-600">
                          -${org.wallet?.totalConsumed.toFixed(2) || "0.00"}
                        </div>
                      </div>
                    </div>

                    <Separator />

                    {/* Max Overdraft Setting */}
                    <div className="space-y-2">
                      <Label>最大透支额度 (USD)</Label>
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={maxOverdraft}
                          onChange={(e) => setMaxOverdraft(e.target.value)}
                          className="w-32"
                        />
                        <Button
                          size="sm"
                          onClick={handleSaveMaxOverdraft}
                          disabled={saving}
                        >
                          {saving ? (
                            <RefreshCw className="h-4 w-4 animate-spin" />
                          ) : (
                            <Save className="h-4 w-4" />
                          )}
                          <span className="ml-2">保存</span>
                        </Button>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        该组织允许的最大负余额
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>快速统计</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <Users className="h-6 w-6 mx-auto mb-2 text-muted-foreground" />
                        <div className="text-2xl font-bold">{org.membersCount}</div>
                        <div className="text-sm text-muted-foreground">成员</div>
                      </div>
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <Gamepad2 className="h-6 w-6 mx-auto mb-2 text-muted-foreground" />
                        <div className="text-2xl font-bold">{org.gamesCount}</div>
                        <div className="text-sm text-muted-foreground">游戏</div>
                      </div>
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <DollarSign className="h-6 w-6 mx-auto mb-2 text-muted-foreground" />
                        <div className="text-2xl font-bold">${org.wallet?.maxOverdraft || 10}</div>
                        <div className="text-sm text-muted-foreground">最大透支额度</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Members Tab */}
              <TabsContent value="members" className="pr-4">
                <Card>
                  <CardHeader>
                    <CardTitle>组织成员</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>成员</TableHead>
                          <TableHead>角色</TableHead>
                          <TableHead>加入时间</TableHead>
                          <TableHead className="text-right">操作</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {org.members.map((member) => (
                          <TableRow key={member.userId}>
                            <TableCell>
                              <div className="flex flex-col gap-1">
                                <UserChip
                                  userId={member.userId}
                                  name={getMemberName(member)}
                                  imageUrl={member.imageUrl}
                                />
                                {member.email && (
                                  <div className="text-sm text-muted-foreground">
                                    {member.email}
                                  </div>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant={member.role === "org:admin" ? "default" : "secondary"}>
                                {member.role === "org:admin" ? "管理员" : "成员"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {formatDate(member.createdAt)}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() => setMemberToRemove(member)}
                              >
                                <Trash2 className="h-4 w-4" />
                                <span className="ml-1">移除</span>
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Games Tab */}
              <TabsContent value="games" className="pr-4">
                <Card>
                  <CardHeader>
                    <CardTitle>组织游戏</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {org.games.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        该组织暂无游戏
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>游戏</TableHead>
                            <TableHead>创建时间</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {org.games.map((game) => (
                            <TableRow key={game.id}>
                              <TableCell>
                                <div className="flex items-center gap-3">
                                  {game.icon ? (
                                    <Avatar className="h-8 w-8">
                                      <AvatarImage src={game.icon} />
                                      <AvatarFallback>{game.name.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                  ) : (
                                    <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
                                      <Gamepad2 className="h-4 w-4 text-muted-foreground" />
                                    </div>
                                  )}
                                  <div>
                                    <div className="font-medium">{game.name}</div>
                                    {game.description && (
                                      <div className="text-sm text-muted-foreground truncate max-w-xs">
                                        {game.description}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell className="text-muted-foreground">
                                {formatDate(game.createdAt)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Wallet Tab */}
              <TabsContent value="wallet" className="space-y-4 pr-4">
                {/* Balance Adjustment */}
                <Card>
                  <CardHeader>
                    <CardTitle>调整余额</CardTitle>
                    <CardDescription>为组织钱包充值或扣减资金</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center gap-4">
                      <Select
                        value={adjustAction}
                        onValueChange={(v) => setAdjustAction(v as "recharge" | "deduct")}
                      >
                        <SelectTrigger className="w-32">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="recharge">
                            <div className="flex items-center gap-2">
                              <Plus className="h-4 w-4 text-green-600" />
                              充值
                            </div>
                          </SelectItem>
                          <SelectItem value="deduct">
                            <div className="flex items-center gap-2">
                              <Minus className="h-4 w-4 text-red-600" />
                              扣减
                            </div>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="金额 (USD)"
                        value={adjustAmount}
                        onChange={(e) => setAdjustAmount(e.target.value)}
                        className="w-32"
                      />
                      <Input
                        placeholder="调整原因……"
                        value={adjustReason}
                        onChange={(e) => setAdjustReason(e.target.value)}
                        className="flex-1"
                      />
                      <Button
                        onClick={handleAdjustBalance}
                        disabled={adjusting || !adjustAmount || !adjustReason}
                      >
                        {adjusting ? (
                          <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : (
                          "提交"
                        )}
                      </Button>
                    </div>

                    {adjustAction === "deduct" && (
                      <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 p-2 rounded">
                        <AlertTriangle className="h-4 w-4" />
                        扣减操作将减少组织钱包余额
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Transaction History */}
                <Card>
                  <CardHeader>
                    <CardTitle>交易记录</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {loadingTransactions ? (
                      <div className="flex items-center justify-center py-8">
                        <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
                      </div>
                    ) : transactions.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        暂无交易记录
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>类型</TableHead>
                            <TableHead>金额</TableHead>
                            <TableHead>操作后余额</TableHead>
                            <TableHead>描述</TableHead>
                            <TableHead>日期</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {transactions.map((tx) => (
                            <TableRow key={tx.id}>
                              <TableCell>
                                <Badge variant="outline">
                                  {tx.transaction_type}
                                </Badge>
                              </TableCell>
                              <TableCell className={parseFloat(tx.amount_usd) >= 0 ? "text-green-600" : "text-red-600"}>
                                {tx.amount_display}
                              </TableCell>
                              <TableCell>
                                ${parseFloat(tx.balance_after_usd).toFixed(2)}
                              </TableCell>
                              <TableCell className="text-muted-foreground truncate max-w-xs">
                                {tx.description || "-"}
                              </TableCell>
                              <TableCell className="text-muted-foreground">
                                {formatDate(tx.created_at)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </ScrollArea>
          </Tabs>
        ) : null}
      </DialogContent>

      <ConfirmDialog
        open={!!memberToRemove}
        onOpenChange={(open) => {
          if (!open) setMemberToRemove(null)
        }}
        title="移除组织成员"
        description={
          memberToRemove
            ? `确定将 ${getMemberName(memberToRemove)} 从该组织移除？此操作会撤销其在组织内的访问权限。`
            : ""
        }
        confirmLabel="移除"
        variant="destructive"
        successToast="成员已移除"
        action={async () => {
          if (!orgId || !memberToRemove)
            return { ok: false as const, code: "VALIDATION" as const, message: "缺少成员信息" }
          return removeOrgMemberAction({ orgId, userId: memberToRemove.userId })
        }}
        onSuccess={() => {
          setMemberToRemove(null)
          fetchOrgDetail()
          onUpdated()
        }}
      />
    </Dialog>
  )
}
