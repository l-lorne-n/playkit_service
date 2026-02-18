"use client"

import { useState, useEffect } from "react"
import { useTranslations, useLocale } from "next-intl"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@playkit/ui"
import {
  KeyIcon,
  CopyIcon,
  CheckIcon,
  RefreshCwIcon,
  PlusIcon,
  MoreVerticalIcon,
  EditIcon,
  TrashIcon,
  RotateCcwIcon,
  AlertTriangleIcon,
  SearchIcon,
  DollarSignIcon,
  WalletIcon,
} from "lucide-react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui"
import { toast } from "sonner"
import { SkeletonRows } from "@playkit/ui"
import { LoadingState } from "@playkit/ui"
import { motion } from "framer-motion"
import { formatDbTimestamp } from "@/lib/date-utils"
import { getResponseErrorMessage } from "@/lib/api-error-utils"

interface Token {
  id: string
  game_id: string | null
  user_uuid: string
  token_type: "developer" | "player"
  name: string | null
  is_active: boolean
  created_at: string
  last_used_at: string | null
  expires_at: string | null
  available_balance_usd: string | null
  channel: string | null
}

interface GameInfo {
  id: string
  name: string
}

interface GameTokensListProps {
  gameId?: string
  isHosted?: boolean
  games?: GameInfo[]
}

export function GameTokensList({ gameId, isHosted = false, games }: GameTokensListProps) {
  const t = useTranslations("dashboard.tokens")
  const tc = useTranslations("common")
  const locale = useLocale()
  const [tokens, setTokens] = useState<Token[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [copiedToken, setCopiedToken] = useState<string | null>(null)
  const [gameIdCopied, setGameIdCopied] = useState(false)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [renameDialogOpen, setRenameDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [regenerateDialogOpen, setRegenerateDialogOpen] = useState(false)
  const [balanceDialogOpen, setBalanceDialogOpen] = useState(false)
  const [selectedToken, setSelectedToken] = useState<Token | null>(null)
  const [newTokenName, setNewTokenName] = useState("")
  const [newTokenBudget, setNewTokenBudget] = useState("10")
  const [renameTokenName, setRenameTokenName] = useState("")
  const [newBalance, setNewBalance] = useState("")
  const [actionLoading, setActionLoading] = useState(false)
  const [filterGameId, setFilterGameId] = useState<string | null>(null)

  // Determine API base URL
  const apiUrl = gameId ? `/api/games/${gameId}/tokens` : `/api/tokens`

  // Filter tokens based on search term and game filter
  const filteredTokens = tokens.filter((token) => {
    const matchesSearch =
      token.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      token.id.toLowerCase().includes(searchTerm.toLowerCase())
    if (!matchesSearch) return false
    // Game filter (only in account mode)
    if (!gameId && filterGameId !== null) {
      if (filterGameId === '__account__') return token.game_id === null
      return token.game_id === filterGameId
    }
    return true
  })

  const fetchTokens = async () => {
    try {
      setLoading(true)
      const response = await fetch(apiUrl)
      if (!response.ok) {
        throw new Error(t("fetchFailed"))
      }
      const data = await response.json()
      setTokens(data)
    } catch (error) {
      toast.error(t("fetchFailed"), { description: error instanceof Error ? error.message : tc("error") })
    } finally {
      setLoading(false)
    }
  }

  const createToken = async () => {
    if (!newTokenName.trim()) return

    setActionLoading(true)
    try {
      const budgetValue = parseFloat(newTokenBudget)
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newTokenName.trim(),
          maxBudget: !isNaN(budgetValue) && budgetValue > 0 ? budgetValue : undefined
        }),
      })

      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, t("createFailed")))
      }

      toast.success(t("createSuccess"), { description: t("tokenCreated", { name: newTokenName }) })

      setCreateDialogOpen(false)
      setNewTokenName("")
      setNewTokenBudget("10")
      fetchTokens()
    } catch (error) {
      toast.error(t("createFailed"), { description: error instanceof Error ? error.message : tc("error") })
    } finally {
      setActionLoading(false)
    }
  }

  const renameToken = async () => {
    if (!selectedToken || !renameTokenName.trim()) return

    setActionLoading(true)
    try {
      const response = await fetch(apiUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tokenId: selectedToken.id,
          name: renameTokenName.trim(),
          action: "rename",
        }),
      })

      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, t("renameFailed")))
      }

      toast.success(t("renameSuccess"), { description: t("tokenRenamed", { name: renameTokenName }) })

      setRenameDialogOpen(false)
      setSelectedToken(null)
      setRenameTokenName("")
      fetchTokens()
    } catch (error) {
      toast.error(t("renameFailed"), { description: error instanceof Error ? error.message : tc("error") })
    } finally {
      setActionLoading(false)
    }
  }

  const regenerateToken = async () => {
    if (!selectedToken) return

    setActionLoading(true)
    try {
      const response = await fetch(apiUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tokenId: selectedToken.id,
          action: "regenerate",
        }),
      })

      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, t("regenerateFailed")))
      }

      toast.success(t("regenerateSuccess"), { description: t("tokenRotated", { name: selectedToken.name ?? '' }) })

      setRegenerateDialogOpen(false)
      setSelectedToken(null)
      fetchTokens()
    } catch (error) {
      toast.error(t("regenerateFailed"), { description: error instanceof Error ? error.message : tc("error") })
    } finally {
      setActionLoading(false)
    }
  }

  const deleteToken = async () => {
    if (!selectedToken) return

    setActionLoading(true)
    try {
      const response = await fetch(apiUrl, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tokenId: selectedToken.id }),
      })

      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, t("deleteFailed")))
      }

      toast.success(t("deleteSuccess"), { description: t("tokenDeleted", { name: selectedToken.name ?? '' }) })

      setDeleteDialogOpen(false)
      setSelectedToken(null)
      fetchTokens()
    } catch (error) {
      toast.error(t("deleteFailed"), { description: error instanceof Error ? error.message : tc("error") })
    } finally {
      setActionLoading(false)
    }
  }

  const copyToken = async (tokenId: string) => {
    try {
      await navigator.clipboard.writeText(tokenId)
      setCopiedToken(tokenId)
      setTimeout(() => setCopiedToken(null), 2000)
      toast.success(t("copySuccess"), { description: t("tokenCopied") })
    } catch (error) {
      toast.error(t("copyFailed"), { description: t("copyFailedDescription") })
    }
  }

  const copyGameId = async () => {
    if (!gameId) return
    try {
      await navigator.clipboard.writeText(gameId)
      setGameIdCopied(true)
      setTimeout(() => setGameIdCopied(false), 2000)
    } catch (error) {
      console.error('Failed to copy game ID:', error)
    }
  }

  const formatTokenDisplay = (tokenId: string) => {
    return `${tokenId.substring(0, 12)}...${tokenId.substring(tokenId.length - 8)}`
  }

  const openRenameDialog = (token: Token) => {
    setSelectedToken(token)
    setRenameTokenName(token.name || "")
    setRenameDialogOpen(true)
  }

  const openDeleteDialog = (token: Token) => {
    setSelectedToken(token)
    setDeleteDialogOpen(true)
  }

  const openRegenerateDialog = (token: Token) => {
    setSelectedToken(token)
    setRegenerateDialogOpen(true)
  }

  const openBalanceDialog = (token: Token) => {
    setSelectedToken(token)
    setNewBalance(token.available_balance_usd || "10")
    setBalanceDialogOpen(true)
  }

  const updateTokenBalance = async () => {
    if (!selectedToken) return

    const balanceValue = parseFloat(newBalance)
    if (isNaN(balanceValue) || balanceValue < 0) {
      toast.error(t("balanceInvalid") || "Invalid balance", { description: t("balanceInvalidDesc") || "Balance must be a non-negative number" })
      return
    }

    setActionLoading(true)
    try {
      const response = await fetch(apiUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tokenId: selectedToken.id,
          action: "setBalance",
          balance: balanceValue,
        }),
      })

      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, t("balanceUpdateFailed") || "Failed to update balance"))
      }

      toast.success(t("balanceUpdateSuccess") || "Balance updated", {
        description: t("balanceUpdated", { balance: balanceValue.toFixed(2) }) || `Balance set to $${balanceValue.toFixed(2)}`
      })

      setBalanceDialogOpen(false)
      setSelectedToken(null)
      setNewBalance("")
      fetchTokens()
    } catch (error) {
      toast.error(t("balanceUpdateFailed") || "Failed to update balance", { description: error instanceof Error ? error.message : tc("error") })
    } finally {
      setActionLoading(false)
    }
  }

  const updateTokenBalanceUnlimited = async () => {
    if (!selectedToken) return

    setActionLoading(true)
    try {
      const response = await fetch(apiUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tokenId: selectedToken.id,
          action: "setUnlimited",
        }),
      })

      if (!response.ok) {
        throw new Error(await getResponseErrorMessage(response, t("balanceUpdateFailed") || "Failed to update balance"))
      }

      toast.success(t("balanceUpdateSuccess") || "Balance updated", {
        description: t("balanceSetUnlimited") || "Balance set to unlimited"
      })

      setBalanceDialogOpen(false)
      setSelectedToken(null)
      setNewBalance("")
      fetchTokens()
    } catch (error) {
      toast.error(t("balanceUpdateFailed") || "Failed to update balance", { description: error instanceof Error ? error.message : tc("error") })
    } finally {
      setActionLoading(false)
    }
  }

  // Format balance display
  const formatBalance = (balance: string | null): string => {
    if (balance === null) return "∞"  // Unlimited
    const num = parseFloat(balance)
    if (isNaN(num)) return "∞"
    return `$${num.toFixed(2)}`
  }

  useEffect(() => {
    fetchTokens()
  }, [gameId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Helper: get game name by ID
  const getGameName = (gId: string | null): string | null => {
    if (!gId || !games) return null
    return games.find(g => g.id === gId)?.name || null
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="py-6">
          <LoadingState loading={loading}>
            <SkeletonRows count={3} height="h-12" />
          </LoadingState>
        </CardContent>
      </Card>
    )
  }

  const activeTokens = tokens.filter((t) => t.is_active)
  const tokenLimit = gameId ? 5 : 10
  const canCreateMore = activeTokens.length < tokenLimit && !isHosted

  return (
    <Card>
      <CardHeader className="border-b border-gray-200 bg-gray-50/50">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-xl font-semibold text-gray-900">{t("title")}</CardTitle>
            <CardDescription className="text-gray-600">{t("description")}</CardDescription>
          </div>
          <div className="flex space-x-2">
            <Button onClick={fetchTokens} variant="outline" size="sm" className="shadow-sm bg-transparent">
              <RefreshCwIcon className="h-4 w-4 mr-2" />
              {t("refresh")}
            </Button>
            {canCreateMore && (
              <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" className="shadow-sm">
                    <PlusIcon className="h-4 w-4 mr-2" />
                    {t("createToken")}
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                    style={{ backdropFilter: 'blur(10px)' }}
                  >
                    <DialogHeader>
                      <DialogTitle>{t("createDialog")}</DialogTitle>
                      <DialogDescription>{t("createDialogDescription")}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div>
                        <Label htmlFor="tokenName">{t("name")}</Label>
                        <Input
                          id="tokenName"
                          value={newTokenName}
                          onChange={(e) => setNewTokenName(e.target.value)}
                          placeholder={t("namePlaceholder")}
                          maxLength={50}
                          disabled={isHosted}
                        />
                      </div>
                      <div>
                        <Label htmlFor="tokenBudget">{t("maxBudget")}</Label>
                        <div className="relative">
                          <DollarSignIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="tokenBudget"
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={newTokenBudget}
                            onChange={(e) => setNewTokenBudget(e.target.value)}
                            placeholder={t("maxBudgetPlaceholder")}
                            className="pl-9"
                            disabled={isHosted}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">{t("maxBudgetDescription")}</p>
                      </div>
                      <div className="flex justify-end space-x-2">
                        <Button variant="outline" onClick={() => setCreateDialogOpen(false)} disabled={actionLoading}>
                          {tc("cancel")}
                        </Button>
                        <Button onClick={createToken} disabled={!newTokenName.trim() || actionLoading || isHosted}>
                          {actionLoading ? t("creating") : t("create")}
                        </Button>
                      </div>
                    </div>
                  </motion.div>
                </DialogContent>
              </Dialog>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {activeTokens.length === 0 ? (
          <div className="text-center py-16">
            <div className="w-20 h-20 bg-gradient-to-br from-yellow-100 to-yellow-200 rounded-full flex items-center justify-center mx-auto mb-6">
              <KeyIcon className="h-10 w-10 text-yellow-600" />
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-3">{t("noTokens")}</h3>
            <p className="text-gray-600 mb-8 max-w-md mx-auto">{t("noTokensDescription")}</p>
            {!isHosted && (
              <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="lg" className="shadow-sm">
                    <PlusIcon className="h-4 w-4 mr-2" />
                    {t("createFirstToken")}
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                    style={{ backdropFilter: 'blur(10px)' }}
                  >
                    <DialogHeader>
                      <DialogTitle>{t("createDialog")}</DialogTitle>
                      <DialogDescription>{t("createDialogDescription")}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div>
                        <Label htmlFor="tokenName">{t("name")}</Label>
                        <Input
                          id="tokenName"
                          value={newTokenName}
                          onChange={(e) => setNewTokenName(e.target.value)}
                          placeholder={t("namePlaceholder")}
                          maxLength={50}
                          disabled={isHosted}
                        />
                      </div>
                      <div>
                        <Label htmlFor="tokenBudget">{t("maxBudget")}</Label>
                        <div className="relative">
                          <DollarSignIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="tokenBudget"
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={newTokenBudget}
                            onChange={(e) => setNewTokenBudget(e.target.value)}
                            placeholder={t("maxBudgetPlaceholder")}
                            className="pl-9"
                            disabled={isHosted}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">{t("maxBudgetDescription")}</p>
                      </div>
                      <div className="flex justify-end space-x-2">
                        <Button variant="outline" onClick={() => setCreateDialogOpen(false)} disabled={actionLoading}>
                          {tc("cancel")}
                        </Button>
                        <Button onClick={createToken} disabled={!newTokenName.trim() || actionLoading || isHosted}>
                          {actionLoading ? t("creating") : t("create")}
                        </Button>
                      </div>
                    </div>
                  </motion.div>
                </DialogContent>
              </Dialog>
            )}
            {isHosted && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 max-w-md mx-auto">
                <p className="text-sm text-blue-700">{t("hostedCannotCreate")}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Game ID Display (only in game mode) */}
            {gameId && (
              <div className="bg-gray-50 p-3 lg:p-4 rounded-lg border border-gray-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-gray-600">{t("gameId")}</span>
                  <button
                    onClick={copyGameId}
                    className="flex items-center gap-2 font-mono text-xs bg-white px-3 py-1.5 rounded border hover:bg-gray-50 transition-colors cursor-pointer group"
                    title={t("clickToCopy")}
                  >
                    <code>{gameId}</code>
                    {gameIdCopied ? (
                      <CheckIcon className="h-3 w-3 text-green-600" />
                    ) : (
                      <CopyIcon className="h-3 w-3 text-gray-400 group-hover:text-gray-600" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Game filter (only in account mode) */}
            {!gameId && games && games.length > 0 && (
              <div className="flex items-center gap-3">
                <Select
                  value={filterGameId ?? "all"}
                  onValueChange={v => setFilterGameId(v === "all" ? null : v)}
                >
                  <SelectTrigger className="w-[200px]">
                    <SelectValue placeholder={t("allGames") || "All Games"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("allGames") || "All Games"}</SelectItem>
                    <SelectItem value="__account__">{t("accountLevel") || "Account Level"}</SelectItem>
                    {games.map(g => (
                      <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <span className="text-sm text-muted-foreground">
                  {filteredTokens.length} {t("tokensCount") || "tokens"}
                </span>
              </div>
            )}

            {/* Table */}
            <div className="border border-gray-200 rounded-lg overflow-hidden shadow-sm">
              <Table>
                <TableHeader>
                  <TableRow className="bg-gray-50/50 hover:bg-gray-50/50 border-gray-200">
                    <TableHead className="font-semibold text-gray-900">{t("name")}</TableHead>
                    <TableHead className="font-semibold text-gray-900">{t("token")}</TableHead>
                    {!gameId && (
                      <TableHead className="font-semibold text-gray-900">{t("scope") || "Scope"}</TableHead>
                    )}
                    <TableHead className="font-semibold text-gray-900">{t("balance") || "Balance"}</TableHead>
                    <TableHead className="font-semibold text-gray-900">{t("expiresAt") || "Expires"}</TableHead>
                    <TableHead className="font-semibold text-gray-900">{t("createdAt")}</TableHead>
                    <TableHead className="font-semibold text-gray-900">{t("lastUsed")}</TableHead>
                    <TableHead className="font-semibold text-gray-900 text-right">{tc("actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTokens.map((token) => (
                    <TableRow key={token.id} className="hover:bg-gray-50/50 border-gray-200">
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          {token.name || t("unnamedToken")}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <code className="text-xs bg-gray-100 px-2 py-1 rounded font-mono text-gray-800">
                            {formatTokenDisplay(token.id)}
                          </code>
                          <Button variant="outline" size="sm" onClick={() => copyToken(token.id)} className="shadow-sm">
                            {copiedToken === token.id ? (
                              <CheckIcon className="h-4 w-4" />
                            ) : (
                              <CopyIcon className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      </TableCell>
                      {!gameId && (
                        <TableCell>
                          {token.game_id ? (
                            <Badge variant="outline" className="text-xs">
                              {getGameName(token.game_id) || t("gameBound") || "Game"}
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-xs">
                              {t("accountLevel") || "Account"}
                            </Badge>
                          )}
                        </TableCell>
                      )}
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <span className={`text-sm font-medium ${token.available_balance_usd === null ? 'text-green-600' : 'text-gray-900'}`}>
                            {formatBalance(token.available_balance_usd)}
                          </span>
                          {token.channel === 'device_auth' && (
                            <Badge variant="outline" className="text-xs">SDK</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {token.expires_at ? formatDbTimestamp(token.expires_at, locale) : (t("never") || "Never")}
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {formatDbTimestamp(token.created_at, locale)}
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {token.last_used_at ? formatDbTimestamp(token.last_used_at, locale) : t("never")}
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" disabled={isHosted}>
                              <MoreVerticalIcon className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openRenameDialog(token)} disabled={isHosted}>
                              <EditIcon className="h-4 w-4 mr-2" />
                              {t("rename")}
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openBalanceDialog(token)} disabled={isHosted}>
                              <WalletIcon className="h-4 w-4 mr-2" />
                              {t("editBalance") || "Edit Balance"}
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openRegenerateDialog(token)} disabled={isHosted}>
                              <RotateCcwIcon className="h-4 w-4 mr-2" />
                              {t("regenerate")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => openDeleteDialog(token)}
                              className="text-red-600 focus:text-red-600"
                              disabled={isHosted}
                            >
                              <TrashIcon className="h-4 w-4 mr-2" />
                              {t("delete")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {!canCreateMore && !isHosted && (
              <div className="text-center py-4 text-sm text-gray-500">{t("maxTokensReached")}</div>
            )}
            {isHosted && <div className="text-center py-4 text-sm text-blue-600">{t("hostedCannotModify")}</div>}
          </div>
        )}

        {/* 重命名对话框 */}
        <Dialog open={renameDialogOpen} onOpenChange={setRenameDialogOpen}>
          <DialogContent>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              style={{ backdropFilter: 'blur(10px)' }}
            >
              <DialogHeader>
                <DialogTitle>{t("renameDialog")}</DialogTitle>
                <DialogDescription>{t("renameDialogDescription")}</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="renameTokenName">{t("name")}</Label>
                  <Input
                    id="renameTokenName"
                    value={renameTokenName}
                    onChange={(e) => setRenameTokenName(e.target.value)}
                    placeholder={t("namePlaceholder")}
                    maxLength={50}
                    disabled={isHosted}
                  />
                </div>
                <div className="flex justify-end space-x-2">
                  <Button variant="outline" onClick={() => setRenameDialogOpen(false)} disabled={actionLoading}>
                    {tc("cancel")}
                  </Button>
                  <Button onClick={renameToken} disabled={!renameTokenName.trim() || actionLoading || isHosted}>
                    {actionLoading ? t("saving") : tc("save")}
                  </Button>
                </div>
              </div>
            </motion.div>
          </DialogContent>
        </Dialog>

        {/* 删除确认对话框 */}
        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              style={{ backdropFilter: 'blur(10px)' }}
            >
              <AlertDialogHeader>
                <div className="flex items-center space-x-2">
                  <AlertTriangleIcon className="h-5 w-5 text-red-600" />
                  <AlertDialogTitle>{t("deleteDialogTitle")}</AlertDialogTitle>
                </div>
                <AlertDialogDescription className="text-left">
                  {selectedToken && (
                    <div className="space-y-2">
                      <p>{t("deleteAboutTo")}</p>
                      <div className="bg-gray-50 p-3 rounded border">
                        <p className="font-semibold">{selectedToken.name || t("unnamedToken")}</p>
                        <p className="text-sm text-gray-600">Token ID: {formatTokenDisplay(selectedToken.id)}</p>
                        <p className="text-sm text-gray-600">
                          {t("createdAt")}: {formatDbTimestamp(selectedToken.created_at, locale)}
                        </p>
                      </div>
                      <div className="bg-red-50 p-3 rounded border border-red-200">
                        <p className="text-red-800 font-medium">⚠️ {t("warning")}:</p>
                        <ul className="text-red-700 text-sm mt-1 space-y-1">
                          <li>• {t("deleteWarning1")}</li>
                          <li>• {t("deleteWarning2")}</li>
                          <li>• {t("deleteWarning3")}</li>
                        </ul>
                      </div>
                    </div>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={actionLoading}>{tc("cancel")}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={deleteToken}
                  disabled={actionLoading || isHosted}
                  className="bg-red-600 hover:bg-red-700"
                >
                  {actionLoading ? t("deleting") : t("confirmDelete")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </motion.div>
          </AlertDialogContent>
        </AlertDialog>

        {/* 轮转确认对话框 */}
        <AlertDialog open={regenerateDialogOpen} onOpenChange={setRegenerateDialogOpen}>
          <AlertDialogContent>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              style={{ backdropFilter: 'blur(10px)' }}
            >
              <AlertDialogHeader>
                <div className="flex items-center space-x-2">
                  <AlertTriangleIcon className="h-5 w-5 text-orange-600" />
                  <AlertDialogTitle>{t("regenerateDialogTitle")}</AlertDialogTitle>
                </div>
                <AlertDialogDescription className="text-left">
                  {selectedToken && (
                    <div className="space-y-2">
                      <p>{t("regenerateAboutTo")}</p>
                      <div className="bg-gray-50 p-3 rounded border">
                        <p className="font-semibold">{selectedToken.name || t("unnamedToken")}</p>
                        <p className="text-sm text-gray-600">{t("currentToken")}: {formatTokenDisplay(selectedToken.id)}</p>
                        <p className="text-sm text-gray-600">
                          {t("createdAt")}: {formatDbTimestamp(selectedToken.created_at, locale)}
                        </p>
                      </div>
                      <div className="bg-orange-50 p-3 rounded border border-orange-200">
                        <p className="text-orange-800 font-medium">⚠️ {t("notice")}:</p>
                        <ul className="text-orange-700 text-sm mt-1 space-y-1">
                          <li>• {t("regenerateWarning1")}</li>
                          <li>• {t("regenerateWarning2")}</li>
                          <li>• {t("regenerateWarning3")}</li>
                          <li>• {t("regenerateWarning4")}</li>
                        </ul>
                      </div>
                    </div>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={actionLoading}>{tc("cancel")}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={regenerateToken}
                  disabled={actionLoading || isHosted}
                  className="bg-orange-600 hover:bg-orange-700"
                >
                  {actionLoading ? t("regenerating") : t("confirmRegenerate")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </motion.div>
          </AlertDialogContent>
        </AlertDialog>

        {/* 余额编辑对话框 */}
        <Dialog open={balanceDialogOpen} onOpenChange={setBalanceDialogOpen}>
          <DialogContent>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              style={{ backdropFilter: 'blur(10px)' }}
            >
              <DialogHeader>
                <DialogTitle>{t("editBalanceTitle") || "Edit Token Balance"}</DialogTitle>
                <DialogDescription>
                  {t("editBalanceDesc") || "Set the spending quota for this developer token. API calls consume both the organization wallet and this quota."}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                {selectedToken && (
                  <div className="bg-gray-50 p-3 rounded border">
                    <p className="font-semibold">{selectedToken.name || t("unnamedToken")}</p>
                    <p className="text-sm text-gray-600">Token ID: {formatTokenDisplay(selectedToken.id)}</p>
                    <p className="text-sm text-gray-600">
                      {t("currentBalance") || "Current Balance"}: {formatBalance(selectedToken.available_balance_usd)}
                    </p>
                  </div>
                )}
                <div>
                  <Label htmlFor="tokenBalance">{t("newBalance") || "New Balance (USD)"}</Label>
                  <div className="relative mt-1">
                    <DollarSignIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      id="tokenBalance"
                      type="number"
                      min="0"
                      max="10000"
                      step="0.01"
                      value={newBalance}
                      onChange={(e) => setNewBalance(e.target.value)}
                      placeholder="10.00"
                      className="pl-10"
                      disabled={isHosted}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {t("balanceNote") || "Set a spending quota for this token. Use the Unlimited button to remove the limit."}
                  </p>
                </div>
                <div className="flex justify-end space-x-2">
                  <Button
                    variant="outline"
                    onClick={updateTokenBalanceUnlimited}
                    disabled={actionLoading || isHosted}
                  >
                    {t("setUnlimited") || "Set Unlimited"}
                  </Button>
                  <div className="flex-1" />
                  <Button variant="outline" onClick={() => setBalanceDialogOpen(false)} disabled={actionLoading}>
                    {tc("cancel")}
                  </Button>
                  <Button onClick={updateTokenBalance} disabled={actionLoading || isHosted}>
                    {actionLoading ? t("saving") : tc("save")}
                  </Button>
                </div>
              </div>
            </motion.div>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  )
}
