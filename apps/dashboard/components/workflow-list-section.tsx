"use client"

import { useCallback, useEffect, useState } from "react"
import { Provider, useAtom } from "jotai"
import { nodesAtom, edgesAtom, isDirtyAtom, workflowIdAtom } from "@/lib/microbackend/editor/atoms"
import { WorkflowEditor } from "./workflow-editor"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Plus, ExternalLink, MoreVertical, Trash2, Upload, Pencil } from "lucide-react"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "sonner"
import type { Node, Edge } from "@xyflow/react"

interface Workflow {
  id: string
  name: string
  slug: string
  status: string
  version: number
  http_method: string
  auth_mode: string
  created_at: string
  updated_at: string
  definition_json?: unknown
}

const MB_API = process.env.NEXT_PUBLIC_MICROBACKEND_URL || ''

export function WorkflowListSection({ gameId }: { gameId: string }) {
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [loading, setLoading] = useState(true)
  const [editingWorkflow, setEditingWorkflow] = useState<Workflow | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newSlug, setNewSlug] = useState('')

  const fetchWorkflows = useCallback(async () => {
    try {
      const res = await fetch(`${MB_API}/api/workflows?gameId=${gameId}`)
      if (res.ok) {
        const data = await res.json()
        setWorkflows(data)
      }
    } finally {
      setLoading(false)
    }
  }, [gameId])

  useEffect(() => { fetchWorkflows() }, [fetchWorkflows])

  const handleCreate = async () => {
    if (!newName || !newSlug) return
    const res = await fetch(`${MB_API}/api/workflows`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId, name: newName, slug: newSlug }),
    })
    if (res.ok) {
      setCreateOpen(false)
      setNewName('')
      setNewSlug('')
      fetchWorkflows()
      toast.success('Workflow created')
    } else {
      const err = await res.json()
      toast.error(err.error ?? 'Failed to create workflow')
    }
  }

  const handlePublish = async (wf: Workflow, action: 'publish' | 'unpublish') => {
    const res = await fetch(`${MB_API}/api/workflows/${wf.id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })
    if (res.ok) {
      fetchWorkflows()
      toast.success(action === 'publish' ? 'Published' : 'Unpublished')
    }
  }

  const handleDelete = async (wf: Workflow) => {
    const res = await fetch(`${MB_API}/api/workflows/${wf.id}`, { method: 'DELETE' })
    if (res.ok) {
      fetchWorkflows()
      toast.success('Workflow deleted')
    }
  }

  const handleSave = async (nodes: unknown[], edges: unknown[]) => {
    if (!editingWorkflow) return
    const res = await fetch(`${MB_API}/api/workflows/${editingWorkflow.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ definitionJson: { nodes, edges } }),
    })
    if (res.ok) {
      toast.success('Saved')
      fetchWorkflows()
    } else {
      toast.error('Failed to save')
    }
  }

  const handleTest = async (inputs: Record<string, unknown>) => {
    if (!editingWorkflow) return {}
    const res = await fetch(`${MB_API}/api/workflows/${editingWorkflow.id}/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputs }),
    })
    const result = await res.json()
    if (result.success) {
      toast.success(`Test passed (${result.durationMs}ms, ${result.stepsExecuted} steps)`)
    } else {
      toast.error(`Test failed: ${result.error}`)
    }
    return result
  }

  const openEditor = async (wf: Workflow) => {
    // Fetch full workflow with definition
    const res = await fetch(`${MB_API}/api/workflows/${wf.id}`)
    if (!res.ok) return
    const full = await res.json()
    setEditingWorkflow(full)
  }

  // If editing, show the workflow editor
  if (editingWorkflow) {
    const definition = editingWorkflow.definition_json as unknown as { nodes: Node[]; edges: Edge[] }
    return (
      <Provider>
        <WorkflowEditorWrapper
          workflow={editingWorkflow}
          initialNodes={(definition as any)?.nodes ?? []}
          initialEdges={(definition as any)?.edges ?? []}
          onSave={handleSave}
          onTest={handleTest}
          onBack={() => { setEditingWorkflow(null); fetchWorkflows() }}
        />
      </Provider>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Workflows</h2>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button size="sm"><Plus className="h-4 w-4 mr-1" /> New Workflow</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Workflow</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Name</Label>
                <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="My Workflow" />
              </div>
              <div>
                <Label>Slug (URL path)</Label>
                <Input
                  value={newSlug}
                  onChange={(e) => setNewSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                  placeholder="my-workflow"
                  className="font-mono"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Endpoint: /api/microbackend/{'{gameId}'}/{newSlug || '...'}
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={handleCreate} disabled={!newName || !newSlug}>Create</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading...</div>
      ) : workflows.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No workflows yet. Create one to define a custom API endpoint.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {workflows.map(wf => (
            <Card key={wf.id} className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => openEditor(wf)}>
              <CardContent className="py-3 px-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{wf.name}</span>
                      <Badge variant={wf.status === 'published' ? 'default' : 'secondary'} className="text-[10px]">
                        {wf.status}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] font-mono">{wf.http_method}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground font-mono mt-0.5">
                      /{wf.slug} &middot; v{wf.version}
                    </p>
                  </div>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="icon" className="h-7 w-7">
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenuItem onClick={() => openEditor(wf)}>
                      <Pencil className="h-3.5 w-3.5 mr-2" /> Edit
                    </DropdownMenuItem>
                    {wf.status !== 'published' ? (
                      <DropdownMenuItem onClick={() => handlePublish(wf, 'publish')}>
                        <Upload className="h-3.5 w-3.5 mr-2" /> Publish
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem onClick={() => handlePublish(wf, 'unpublish')}>
                        <ExternalLink className="h-3.5 w-3.5 mr-2" /> Unpublish
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(wf)}>
                      <Trash2 className="h-3.5 w-3.5 mr-2" /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

/** Wrapper that initializes atoms from loaded workflow data */
function WorkflowEditorWrapper({
  workflow,
  initialNodes,
  initialEdges,
  onSave,
  onTest,
  onBack,
}: {
  workflow: Workflow
  initialNodes: Node[]
  initialEdges: Edge[]
  onSave: (nodes: unknown[], edges: unknown[]) => Promise<void>
  onTest: (inputs: Record<string, unknown>) => Promise<unknown>
  onBack: () => void
}) {
  const [, setNodes] = useAtom(nodesAtom)
  const [, setEdges] = useAtom(edgesAtom)
  const [, setDirty] = useAtom(isDirtyAtom)
  const [, setWorkflowId] = useAtom(workflowIdAtom)

  useEffect(() => {
    setNodes(initialNodes)
    setEdges(initialEdges)
    setWorkflowId(workflow.id)
    setDirty(false)
  }, [workflow.id, initialNodes, initialEdges, setNodes, setEdges, setWorkflowId, setDirty])

  return (
    <div className="h-[calc(100vh-120px)]">
      <WorkflowEditor
        workflowId={workflow.id}
        workflowName={workflow.name}
        onSave={onSave}
        onTest={onTest}
        onBack={onBack}
      />
    </div>
  )
}
