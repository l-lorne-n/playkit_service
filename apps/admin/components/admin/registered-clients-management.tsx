'use client'

import { useState, useEffect, useCallback } from 'react'
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Switch } from "@playkit/ui"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@playkit/ui"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { toast } from 'sonner'
import { Plus, Trash2, Copy, RefreshCw } from 'lucide-react'

interface RegisteredClient {
  id: string
  client_id: string
  client_name: string
  auto_consent: boolean
  allowed_scopes: string[] | null
  allowed_game_ids: string[] | null
  is_active: boolean
  created_at: string
  notes: string | null
}

export function RegisteredClientsManagement() {
  const [clients, setClients] = useState<RegisteredClient[]>([])
  const [loading, setLoading] = useState(true)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [generatedSecret, setGeneratedSecret] = useState<string | null>(null)

  // Form state
  const [formData, setFormData] = useState({
    client_id: '',
    client_name: '',
    auto_consent: false,
    allowed_scopes: 'player:play',
    notes: '',
  })

  const fetchClients = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/registered-clients')
      const data = await res.json()
      setClients(data.clients || [])
    } catch (error) {
      toast.error('Failed to fetch registered clients')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchClients()
  }, [fetchClients])

  const resetForm = () => {
    setFormData({
      client_id: '',
      client_name: '',
      auto_consent: false,
      allowed_scopes: 'player:play',
      notes: '',
    })
  }

  const handleCreate = async () => {
    try {
      const res = await fetch('/api/admin/registered-clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: formData.client_id,
          client_name: formData.client_name,
          auto_consent: formData.auto_consent,
          allowed_scopes: formData.allowed_scopes.split(',').map(s => s.trim()).filter(Boolean),
          notes: formData.notes || null,
        }),
      })

      const data = await res.json()

      if (data.success) {
        setGeneratedSecret(data.client_secret)  // 显示生成的 secret
        setCreateDialogOpen(false)
        resetForm()
        toast.success('Client created successfully')
        fetchClients()
      } else {
        toast.error(data.error || 'Failed to create client')
      }
    } catch (error) {
      toast.error('Failed to create client')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch('/api/admin/registered-clients', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })

      if (res.ok) {
        toast.success('Client deleted')
        fetchClients()
      } else {
        toast.error('Failed to delete client')
      }
    } catch (error) {
      toast.error('Failed to delete client')
    }
  }

  const handleToggleActive = async (id: string, is_active: boolean) => {
    try {
      const res = await fetch('/api/admin/registered-clients', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, is_active }),
      })

      if (res.ok) {
        toast.success(is_active ? 'Client activated' : 'Client deactivated')
        fetchClients()
      }
    } catch (error) {
      toast.error('Failed to update client')
    }
  }

  const handleRegenerateSecret = async (id: string) => {
    try {
      const res = await fetch('/api/admin/registered-clients/regenerate-secret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })

      const data = await res.json()

      if (data.success) {
        setGeneratedSecret(data.client_secret)
        toast.success('Secret regenerated. Copy it now - it won\'t be shown again!')
      } else {
        toast.error(data.error || 'Failed to regenerate secret')
      }
    } catch (error) {
      toast.error('Failed to regenerate secret')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Registered Clients</CardTitle>
          <CardDescription>
            Manage API clients that can use auto-consent authentication
          </CardDescription>
        </div>
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> Add Client</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Register New Client</DialogTitle>
              <DialogDescription>
                Create a new API client. The secret will be generated automatically.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="client_id">Client ID</Label>
                <Input
                  id="client_id"
                  placeholder="e.g., agentland-space"
                  value={formData.client_id}
                  onChange={(e) => setFormData({ ...formData, client_id: e.target.value })}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="client_name">Display Name</Label>
                <Input
                  id="client_name"
                  placeholder="e.g., Agentland Space"
                  value={formData.client_name}
                  onChange={(e) => setFormData({ ...formData, client_name: e.target.value })}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="allowed_scopes">Allowed Scopes (comma-separated)</Label>
                <Input
                  id="allowed_scopes"
                  placeholder="player:play, developer:full"
                  value={formData.allowed_scopes}
                  onChange={(e) => setFormData({ ...formData, allowed_scopes: e.target.value })}
                />
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  id="auto_consent"
                  checked={formData.auto_consent}
                  onCheckedChange={(checked) => setFormData({ ...formData, auto_consent: checked })}
                />
                <Label htmlFor="auto_consent">Enable Auto-Consent (skip user confirmation)</Label>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="notes">Notes</Label>
                <Input
                  id="notes"
                  placeholder="Optional notes"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleCreate} disabled={!formData.client_id || !formData.client_name}>Create</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>

      {/* Secret Display Dialog */}
      <Dialog open={!!generatedSecret} onOpenChange={() => setGeneratedSecret(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Client Secret Generated</DialogTitle>
            <DialogDescription className="text-red-600">
              Copy this secret now! It will not be shown again.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center space-x-2 p-4 bg-muted rounded-md">
            <code className="flex-1 break-all text-sm">{generatedSecret}</code>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                navigator.clipboard.writeText(generatedSecret || '')
                toast.success('Secret copied to clipboard')
              }}
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setGeneratedSecret(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CardContent>
        {clients.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No registered clients yet. Click "Add Client" to create one.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Client ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Auto-Consent</TableHead>
                <TableHead>Scopes</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clients.map((client) => (
                <TableRow key={client.id}>
                  <TableCell className="font-mono">{client.client_id}</TableCell>
                  <TableCell>{client.client_name}</TableCell>
                  <TableCell>
                    <Badge variant={client.auto_consent ? 'default' : 'secondary'}>
                      {client.auto_consent ? 'Enabled' : 'Disabled'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {client.allowed_scopes?.map((scope) => (
                      <Badge key={scope} variant="outline" className="mr-1">{scope}</Badge>
                    ))}
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={client.is_active}
                      onCheckedChange={(checked) => handleToggleActive(client.id, checked)}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex space-x-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Regenerate Secret"
                        onClick={() => handleRegenerateSecret(client.id)}
                      >
                        <RefreshCw className="h-4 w-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" title="Delete">
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete Client?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This will permanently delete the client "{client.client_name}".
                              Any applications using this client_id will lose access.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleDelete(client.id)}>Delete</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
