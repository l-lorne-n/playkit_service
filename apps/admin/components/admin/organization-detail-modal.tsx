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
  AlertTriangle
} from "lucide-react"
import { toast } from "sonner"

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

  useEffect(() => {
    if (orgId && open) {
      fetchOrgDetail()
    }
  }, [orgId, open])

  const fetchOrgDetail = async () => {
    if (!orgId) return

    setLoading(true)
    try {
      const response = await fetch(`/api/admin/organizations/${orgId}`)
      if (!response.ok) {
        throw new Error("Failed to fetch organization")
      }

      const data = await response.json()
      setOrg(data)
      setMaxOverdraft(data.wallet?.maxOverdraft?.toString() || "10")
    } catch (error) {
      console.error("Failed to fetch organization:", error)
      toast.error("Failed to load organization details")
    } finally {
      setLoading(false)
    }
  }

  const fetchTransactions = async () => {
    if (!orgId) return

    setLoadingTransactions(true)
    try {
      const response = await fetch(`/api/admin/organizations/${orgId}/wallet?limit=50`)
      if (!response.ok) {
        throw new Error("Failed to fetch transactions")
      }

      const data = await response.json()
      setTransactions(data.transactions || [])
    } catch (error) {
      console.error("Failed to fetch transactions:", error)
      toast.error("Failed to load transactions")
    } finally {
      setLoadingTransactions(false)
    }
  }

  const handleSaveMaxOverdraft = async () => {
    if (!orgId) return

    const overdraftValue = parseFloat(maxOverdraft)
    if (isNaN(overdraftValue) || overdraftValue < 0) {
      toast.error("Invalid overdraft value")
      return
    }

    setSaving(true)
    try {
      const response = await fetch(`/api/admin/organizations/${orgId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxOverdraft: overdraftValue })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "Failed to update")
      }

      toast.success("Max overdraft updated")
      fetchOrgDetail()
      onUpdated()
    } catch (error) {
      console.error("Failed to update max overdraft:", error)
      toast.error(error instanceof Error ? error.message : "Failed to update")
    } finally {
      setSaving(false)
    }
  }

  const handleAdjustBalance = async () => {
    if (!orgId) return

    const amount = parseFloat(adjustAmount)
    if (isNaN(amount) || amount <= 0) {
      toast.error("Invalid amount")
      return
    }

    if (!adjustReason.trim()) {
      toast.error("Reason is required")
      return
    }

    setAdjusting(true)
    try {
      const response = await fetch(`/api/admin/organizations/${orgId}/wallet`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: adjustAction,
          amount,
          reason: adjustReason.trim()
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "Failed to adjust balance")
      }

      toast.success(`Balance ${adjustAction === "recharge" ? "added" : "deducted"} successfully`)
      setAdjustAmount("")
      setAdjustReason("")
      fetchOrgDetail()
      fetchTransactions()
      onUpdated()
    } catch (error) {
      console.error("Failed to adjust balance:", error)
      toast.error(error instanceof Error ? error.message : "Failed to adjust balance")
    } finally {
      setAdjusting(false)
    }
  }

  const formatDate = (timestamp: number | string) => {
    const date = typeof timestamp === "number"
      ? new Date(timestamp)
      : new Date(timestamp)
    return date.toLocaleDateString("en-US", {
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
              <DialogTitle className="text-xl">{org?.name || "Loading..."}</DialogTitle>
              <DialogDescription>
                {org?.slug ? `/${org.slug}` : "Organization management"}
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
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="members">Members ({org.membersCount})</TabsTrigger>
              <TabsTrigger value="games">Games ({org.gamesCount})</TabsTrigger>
              <TabsTrigger value="wallet" onClick={() => fetchTransactions()}>Wallet</TabsTrigger>
            </TabsList>

            <ScrollArea className="flex-1 mt-4">
              {/* Overview Tab */}
              <TabsContent value="overview" className="space-y-4 pr-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Wallet className="h-4 w-4" />
                      Wallet Overview
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label className="text-muted-foreground">Current Balance</Label>
                        <div className="text-2xl font-bold">
                          ${org.wallet?.balance.toFixed(2) || "0.00"}
                        </div>
                      </div>
                      <div>
                        <Label className="text-muted-foreground">Wallet Status</Label>
                        <div>
                          <Badge variant={org.wallet?.isActive ? "default" : "destructive"}>
                            {org.wallet?.isActive ? "Active" : "Suspended"}
                          </Badge>
                        </div>
                      </div>
                      <div>
                        <Label className="text-muted-foreground">Total Recharged</Label>
                        <div className="text-lg text-green-600">
                          +${org.wallet?.totalRecharged.toFixed(2) || "0.00"}
                        </div>
                      </div>
                      <div>
                        <Label className="text-muted-foreground">Total Consumed</Label>
                        <div className="text-lg text-red-600">
                          -${org.wallet?.totalConsumed.toFixed(2) || "0.00"}
                        </div>
                      </div>
                    </div>

                    <Separator />

                    {/* Max Overdraft Setting */}
                    <div className="space-y-2">
                      <Label>Max Overdraft (USD)</Label>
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
                          <span className="ml-2">Save</span>
                        </Button>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Maximum negative balance allowed for this organization
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Quick Stats</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <Users className="h-6 w-6 mx-auto mb-2 text-muted-foreground" />
                        <div className="text-2xl font-bold">{org.membersCount}</div>
                        <div className="text-sm text-muted-foreground">Members</div>
                      </div>
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <Gamepad2 className="h-6 w-6 mx-auto mb-2 text-muted-foreground" />
                        <div className="text-2xl font-bold">{org.gamesCount}</div>
                        <div className="text-sm text-muted-foreground">Games</div>
                      </div>
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <DollarSign className="h-6 w-6 mx-auto mb-2 text-muted-foreground" />
                        <div className="text-2xl font-bold">${org.wallet?.maxOverdraft || 10}</div>
                        <div className="text-sm text-muted-foreground">Max Overdraft</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Members Tab */}
              <TabsContent value="members" className="pr-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Organization Members</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Member</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Joined</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {org.members.map((member) => (
                          <TableRow key={member.userId}>
                            <TableCell>
                              <div className="flex items-center gap-3">
                                <Avatar className="h-8 w-8">
                                  <AvatarImage src={member.imageUrl || undefined} />
                                  <AvatarFallback>
                                    {getMemberName(member).charAt(0).toUpperCase()}
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <div className="font-medium">{getMemberName(member)}</div>
                                  {member.email && (
                                    <div className="text-sm text-muted-foreground">
                                      {member.email}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant={member.role === "org:admin" ? "default" : "secondary"}>
                                {member.role === "org:admin" ? "Admin" : "Member"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {formatDate(member.createdAt)}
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
                    <CardTitle>Organization Games</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {org.games.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        No games in this organization
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Game</TableHead>
                            <TableHead>Created</TableHead>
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
                    <CardTitle>Adjust Balance</CardTitle>
                    <CardDescription>Add or deduct funds from the organization wallet</CardDescription>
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
                              Add
                            </div>
                          </SelectItem>
                          <SelectItem value="deduct">
                            <div className="flex items-center gap-2">
                              <Minus className="h-4 w-4 text-red-600" />
                              Deduct
                            </div>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Amount (USD)"
                        value={adjustAmount}
                        onChange={(e) => setAdjustAmount(e.target.value)}
                        className="w-32"
                      />
                      <Input
                        placeholder="Reason for adjustment..."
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
                          "Apply"
                        )}
                      </Button>
                    </div>

                    {adjustAction === "deduct" && (
                      <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 p-2 rounded">
                        <AlertTriangle className="h-4 w-4" />
                        Deducting funds will reduce the organization balance
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Transaction History */}
                <Card>
                  <CardHeader>
                    <CardTitle>Transaction History</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {loadingTransactions ? (
                      <div className="flex items-center justify-center py-8">
                        <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
                      </div>
                    ) : transactions.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        No transactions yet
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Type</TableHead>
                            <TableHead>Amount</TableHead>
                            <TableHead>Balance After</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>Date</TableHead>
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
    </Dialog>
  )
}
