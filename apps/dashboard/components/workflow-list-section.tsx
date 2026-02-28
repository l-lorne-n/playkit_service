"use client"

import { useCallback, useEffect, useRef, useState } from "react"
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
import { Plus, ExternalLink, MoreVertical, Trash2, Upload, Pencil, Download, FileUp } from "lucide-react"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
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

function generateSlug() {
  return crypto.randomUUID().slice(0, 8)
}

export function WorkflowListSection({ gameId }: { gameId: string }) {
  const t = useTranslations("dashboard.workflows")
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [loading, setLoading] = useState(true)
  const [editingWorkflow, setEditingWorkflow] = useState<Workflow | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newSlug, setNewSlug] = useState(generateSlug())

  const fetchWorkflows = useCallback(async () => {
    try {
      const res = await fetch(`/mb-api/workflows?gameId=${gameId}`)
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
    const res = await fetch(`/mb-api/workflows`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId, name: newName, slug: newSlug }),
    })
    if (res.ok) {
      setCreateOpen(false)
      setNewName('')
      setNewSlug(generateSlug())
      fetchWorkflows()
      toast.success(t('created'))
    } else {
      const err = await res.json()
      toast.error(err.error ?? t('createFailed'))
    }
  }

  const handlePublish = async (wf: Workflow, action: 'publish' | 'unpublish') => {
    const res = await fetch(`/mb-api/workflows/${wf.id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })
    if (res.ok) {
      fetchWorkflows()
      toast.success(action === 'publish' ? t('published') : t('unpublished'))
    }
  }

  const handleDelete = async (wf: Workflow) => {
    const res = await fetch(`/mb-api/workflows/${wf.id}`, { method: 'DELETE' })
    if (res.ok) {
      fetchWorkflows()
      toast.success(t('deleted'))
    }
  }

  const handleSave = async (nodes: unknown[], edges: unknown[]) => {
    if (!editingWorkflow) return
    const res = await fetch(`/mb-api/workflows/${editingWorkflow.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ definitionJson: { nodes, edges } }),
    })
    if (res.ok) {
      toast.success(t('saved'))
      fetchWorkflows()
    } else {
      toast.error(t('saveFailed'))
    }
  }

  const handleTest = async (inputs: Record<string, unknown>) => {
    if (!editingWorkflow) return {}
    const res = await fetch(`/mb-api/workflows/${editingWorkflow.id}/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputs }),
    })
    const result = await res.json()
    if (result.success) {
      toast.success(t('testPassed', { duration: result.durationMs, steps: result.stepsExecuted }))
    } else {
      toast.error(t('testFailed', { error: result.error }))
    }
    return result
  }

  const openEditor = async (wf: Workflow) => {
    // Fetch full workflow with definition
    const res = await fetch(`/mb-api/workflows/${wf.id}`)
    if (!res.ok) return
    const full = await res.json()
    setEditingWorkflow(full)
  }

  // ---- Export / Import ----
  const importInputRef = useRef<HTMLInputElement>(null)

  const handleExport = async (wf: Workflow) => {
    const res = await fetch(`/mb-api/workflows/${wf.id}`)
    if (!res.ok) { toast.error('Failed to fetch workflow'); return }
    const full = await res.json()
    const definition = full.definition_json ?? { nodes: [], edges: [] }
    const exportData = { name: wf.name, slug: wf.slug, http_method: wf.http_method, auth_mode: wf.auth_mode, definition }
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${wf.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.workflow.json`
    a.click()
    URL.revokeObjectURL(url)
    toast.success(t('exported'))
  }

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    try {
      const json = JSON.parse(text)
      const definition = json.definition ?? json
      if (!definition.nodes || !definition.edges) {
        toast.error('Invalid workflow file: missing nodes or edges')
        return
      }
      const name = json.name ?? file.name.replace(/\.workflow\.json$|\.json$/, '')
      const slug = generateSlug()
      // Create new workflow
      const createRes = await fetch(`/mb-api/workflows`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameId, name: `${name} (imported)`, slug }),
      })
      if (!createRes.ok) {
        const err = await createRes.json()
        toast.error(err.error ?? 'Failed to create workflow')
        return
      }
      const created = await createRes.json()
      // Save the definition
      const saveRes = await fetch(`/mb-api/workflows/${created.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ definitionJson: definition }),
      })
      if (saveRes.ok) {
        toast.success(t('imported'))
        fetchWorkflows()
      } else {
        toast.error('Failed to save imported workflow definition')
      }
    } catch {
      toast.error('Failed to parse workflow file')
    }
    e.target.value = ''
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
        <h2 className="text-lg font-semibold">{t('title')}</h2>
        <Dialog open={createOpen} onOpenChange={(open) => {
          setCreateOpen(open)
          if (open) setNewSlug(generateSlug())
        }}>
          <DialogTrigger asChild>
            <Button size="sm"><Plus className="h-4 w-4 mr-1" /> {t('newWorkflow')}</Button>
          </DialogTrigger>
          <Button size="sm" variant="outline" onClick={() => importInputRef.current?.click()}>
            <FileUp className="h-4 w-4 mr-1" /> {t('importWorkflow')}
          </Button>
          <input ref={importInputRef} type="file" accept=".json,.workflow.json" className="hidden" onChange={handleImportFile} />
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('createWorkflow')}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>{t('name')}</Label>
                <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t('namePlaceholder')} />
              </div>
              <div>
                <Label>{t('slug')}</Label>
                <Input
                  value={newSlug}
                  onChange={(e) => setNewSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                  placeholder={t('slugPlaceholder')}
                  className="font-mono"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {t('endpoint', { gameId: '{gameId}', slug: newSlug || '...' })}
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={handleCreate} disabled={!newName || !newSlug}>{t('create')}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground">{t('loading')}</div>
      ) : workflows.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            {t('empty')}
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
                      <Pencil className="h-3.5 w-3.5 mr-2" /> {t('edit')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleExport(wf)}>
                      <Download className="h-3.5 w-3.5 mr-2" /> {t('exportWorkflow')}
                    </DropdownMenuItem>
                    {wf.status !== 'published' ? (
                      <DropdownMenuItem onClick={() => handlePublish(wf, 'publish')}>
                        <Upload className="h-3.5 w-3.5 mr-2" /> {t('publish')}
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem onClick={() => handlePublish(wf, 'unpublish')}>
                        <ExternalLink className="h-3.5 w-3.5 mr-2" /> {t('unpublish')}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(wf)}>
                      <Trash2 className="h-3.5 w-3.5 mr-2" /> {t('delete')}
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
