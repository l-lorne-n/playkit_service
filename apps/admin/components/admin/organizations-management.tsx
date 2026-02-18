"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui"
import { Avatar, AvatarFallback, AvatarImage } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Search, Building2, Users, Gamepad2, Wallet, Settings, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { OrganizationDetailModal } from "./organization-detail-modal"

interface OrganizationListItem {
  id: string
  name: string
  slug: string | null
  imageUrl: string | null
  createdAt: number
  membersCount: number
  walletBalance: number
  maxOverdraft: number
  gamesCount: number
}

interface OrganizationsManagementProps {
  initialOrgId?: string | null
  onInitialOrgHandled?: () => void
}

export function OrganizationsManagement({ initialOrgId, onInitialOrgHandled }: OrganizationsManagementProps) {
  const [organizations, setOrganizations] = useState<OrganizationListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [searchInput, setSearchInput] = useState("")
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)

  const pageSize = 20

  const fetchOrganizations = useCallback(async (searchQuery: string, pageNum: number) => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: pageNum.toString(),
        limit: pageSize.toString()
      })
      if (searchQuery) {
        params.set("search", searchQuery)
      }

      const response = await fetch(`/api/admin/organizations?${params}`)
      if (!response.ok) {
        throw new Error("Failed to fetch organizations")
      }

      const data = await response.json()

      if (pageNum === 1) {
        setOrganizations(data.organizations)
      } else {
        setOrganizations(prev => [...prev, ...data.organizations])
      }

      setTotalCount(data.totalCount)
      setHasMore(data.hasMore)
    } catch (error) {
      console.error("Failed to fetch organizations:", error)
      toast.error("Failed to load organizations")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchOrganizations(search, page)
  }, [search, page, fetchOrganizations])

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== search) {
        setSearch(searchInput)
        setPage(1)
      }
    }, 500)
    return () => clearTimeout(timer)
  }, [searchInput, search])

  // Handle initial org ID from navigation
  useEffect(() => {
    if (initialOrgId) {
      setSelectedOrgId(initialOrgId)
      setModalOpen(true)
      onInitialOrgHandled?.()
    }
  }, [initialOrgId, onInitialOrgHandled])

  const handleRefresh = () => {
    setPage(1)
    fetchOrganizations(search, 1)
  }

  const handleLoadMore = () => {
    setPage(prev => prev + 1)
  }

  const handleOpenOrg = (orgId: string) => {
    setSelectedOrgId(orgId)
    setModalOpen(true)
  }

  const handleModalClose = () => {
    setModalOpen(false)
    setSelectedOrgId(null)
  }

  const handleOrgUpdated = () => {
    // Refresh the list after an update
    fetchOrganizations(search, 1)
  }

  const formatBalance = (balance: number): string => {
    if (balance >= 1000) {
      return `$${(balance / 1000).toFixed(1)}k`
    }
    return `$${balance.toFixed(2)}`
  }

  const getBalanceColor = (balance: number): string => {
    if (balance > 10) return "text-green-600"
    if (balance > 0) return "text-yellow-600"
    return "text-red-600"
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5" />
                Organizations
              </CardTitle>
              <CardDescription>
                Manage organizations, wallets, and overdraft limits
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={handleRefresh} disabled={loading}>
              <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {/* Search */}
          <div className="flex items-center gap-4 mb-6">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name or slug..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="text-sm text-muted-foreground">
              {totalCount} organization{totalCount !== 1 ? "s" : ""} found
            </div>
          </div>

          {/* Table */}
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[300px]">Organization</TableHead>
                  <TableHead className="text-center">Members</TableHead>
                  <TableHead className="text-center">Games</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead className="text-right">Max Overdraft</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && organizations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        Loading organizations...
                      </div>
                    </TableCell>
                  </TableRow>
                ) : organizations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                      No organizations found
                    </TableCell>
                  </TableRow>
                ) : (
                  organizations.map((org) => (
                    <TableRow key={org.id} className="cursor-pointer hover:bg-muted/50">
                      <TableCell onClick={() => handleOpenOrg(org.id)}>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-10 w-10">
                            <AvatarImage src={org.imageUrl || undefined} alt={org.name} />
                            <AvatarFallback className="bg-primary/10 text-primary">
                              {org.name.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-medium">{org.name}</div>
                            {org.slug && (
                              <div className="text-sm text-muted-foreground">
                                /{org.slug}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-center" onClick={() => handleOpenOrg(org.id)}>
                        <div className="flex items-center justify-center gap-1">
                          <Users className="h-4 w-4 text-muted-foreground" />
                          <span>{org.membersCount}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-center" onClick={() => handleOpenOrg(org.id)}>
                        <div className="flex items-center justify-center gap-1">
                          <Gamepad2 className="h-4 w-4 text-muted-foreground" />
                          <span>{org.gamesCount}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right" onClick={() => handleOpenOrg(org.id)}>
                        <span className={getBalanceColor(org.walletBalance)}>
                          {formatBalance(org.walletBalance)}
                        </span>
                      </TableCell>
                      <TableCell className="text-right" onClick={() => handleOpenOrg(org.id)}>
                        <Badge variant="outline">
                          ${org.maxOverdraft.toFixed(0)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenOrg(org.id)}
                        >
                          <Settings className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Load More */}
          {hasMore && (
            <div className="flex justify-center mt-4">
              <Button
                variant="outline"
                onClick={handleLoadMore}
                disabled={loading}
              >
                {loading ? "Loading..." : "Load More"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Organization Detail Modal */}
      <OrganizationDetailModal
        orgId={selectedOrgId}
        open={modalOpen}
        onOpenChange={setModalOpen}
        onClose={handleModalClose}
        onUpdated={handleOrgUpdated}
      />
    </div>
  )
}
