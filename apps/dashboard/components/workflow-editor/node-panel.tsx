"use client"

import { useAtom, useAtomValue } from "jotai"
import { nodesAtom, selectedNodeAtom, selectedNodeIdAtom, isDirtyAtom } from "@/lib/microbackend/editor/atoms"
import { NODE_DEFINITIONS } from "@/lib/microbackend/plugins/registry"
import type { NodeType, InputField, ValueSelector } from "@/lib/microbackend/types"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { X, Plus, Trash2 } from "lucide-react"
import { useCallback } from "react"
import { useTranslations } from "next-intl"
import { VariableSelector } from "./config/variable-selector"
import { TemplateTextEditor } from "./config/template-text-editor"
import { ModelSelector } from "./config/model-selector"

export function NodePanel() {
  const t = useTranslations("dashboard.workflowEditor")
  const selectedNode = useAtomValue(selectedNodeAtom)
  const [, setSelectedNodeId] = useAtom(selectedNodeIdAtom)
  const [nodes, setNodes] = useAtom(nodesAtom)
  const [, setDirty] = useAtom(isDirtyAtom)

  const updateNodeConfig = useCallback((key: string, value: unknown) => {
    if (!selectedNode) return
    setNodes(prev => prev.map(n => {
      if (n.id !== selectedNode.id) return n
      return {
        ...n,
        data: {
          ...n.data,
          config: { ...(n.data.config as Record<string, unknown>), [key]: value },
        },
      }
    }))
    setDirty(true)
  }, [selectedNode, setNodes, setDirty])

  if (!selectedNode) {
    return (
      <div className="w-80 border-l bg-card p-4 flex items-center justify-center text-muted-foreground text-sm">
        {t('selectNode')}
      </div>
    )
  }

  const nodeType = selectedNode.type as NodeType
  const def = NODE_DEFINITIONS[nodeType]
  const config = (selectedNode.data.config ?? {}) as Record<string, unknown>
  const nodeId = selectedNode.id

  return (
    <div className="w-80 border-l bg-card flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b">
        <div className="flex items-center gap-2">
          {def && (
            <div
              className="w-5 h-5 rounded flex items-center justify-center"
              style={{ backgroundColor: `${def.color}20`, color: def.color }}
            >
              <def.icon className="w-3 h-3" />
            </div>
          )}
          <span className="font-medium text-sm">{def?.label ?? nodeType}</span>
        </div>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setSelectedNodeId(null)}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-3 space-y-4">
          {/* Node label */}
          <div>
            <Label className="text-xs">{t('label')}</Label>
            <Input
              value={(selectedNode.data.label as string) ?? ''}
              onChange={(e) => {
                setNodes(prev => prev.map(n =>
                  n.id === selectedNode.id ? { ...n, data: { ...n.data, label: e.target.value } } : n
                ))
                setDirty(true)
              }}
              className="h-8 text-sm"
            />
          </div>

          {/* Node-specific config */}
          {nodeType === 'start' && <StartNodeConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'end' && <EndNodeConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'document-query' && <DocumentQueryConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'document-write' && <DocumentWriteConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'blob-upload' && <BlobUploadConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'blob-read' && <BlobReadConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'ai-chat' && <AiChatConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'ai-image' && <AiImageConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'ai-3d' && <Ai3dConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'ai-transcribe' && <AiTranscribeConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'billing' && <BillingConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'http-request' && <HttpRequestConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'random' && <RandomConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'math' && <MathConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'array' && <ArrayConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'condition' && <ConditionConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}
          {nodeType === 'transform' && <TransformConfig config={config} onChange={updateNodeConfig} nodeId={nodeId} />}

          {/* Per-node error handling — for action nodes only */}
          {nodeType !== 'start' && nodeType !== 'end' && nodeType !== 'condition' && (
            <ConfigField label={t('onError')}>
              <Select value={(config.onError as string) ?? 'fail'} onValueChange={(v) => updateNodeConfig('onError', v)}>
                <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="fail">{t('failWorkflow')}</SelectItem>
                  <SelectItem value="continue">{t('continueSkip')}</SelectItem>
                </SelectContent>
              </Select>
            </ConfigField>
          )}

          {/* Output variables */}
          {def && def.outputs.length > 0 && (
            <div>
              <Label className="text-xs text-muted-foreground">{t('outputs')}</Label>
              <div className="mt-1 space-y-1">
                {def.outputs.map(o => (
                  <div key={o.variable} className="flex items-center gap-2 text-xs">
                    <Badge variant="outline" className="font-mono text-[10px]">{o.type}</Badge>
                    <span className="font-medium">{o.variable}</span>
                    <span className="text-muted-foreground truncate">{o.description}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}

// ============================================================
// Node-specific config forms
// ============================================================

type ConfigProps = {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
  nodeId: string
}

function ConfigField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  )
}

const SYSTEM_VARIABLES = [
  { variable: 'sys.userId', type: 'text', description: 'Caller user ID' },
  { variable: 'sys.gameId', type: 'text', description: 'Game ID' },
  { variable: 'sys.timestamp', type: 'number', description: 'Trigger time (ms)' },
  { variable: 'sys.tokenType', type: 'text', description: 'Auth token type' },
] as const

function StartNodeConfig({ config, onChange }: ConfigProps) {
  const t = useTranslations("dashboard.workflowEditor")
  const variables = (config.variables as InputField[]) ?? []

  const addVariable = () => {
    onChange('variables', [...variables, {
      variable: `field${variables.length + 1}`,
      label: `Field ${variables.length + 1}`,
      type: 'text',
      required: false,
    }])
  }

  const updateVariable = (idx: number, updates: Partial<InputField>) => {
    const updated = variables.map((v, i) => i === idx ? { ...v, ...updates } : v)
    onChange('variables', updated)
  }

  const removeVariable = (idx: number) => {
    onChange('variables', variables.filter((_, i) => i !== idx))
  }

  return (
    <div className="space-y-4">
      {/* System variables (auto-injected, read-only) */}
      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground">{t('systemVariables')}</Label>
        <div className="space-y-1">
          {SYSTEM_VARIABLES.map(v => (
            <div key={v.variable} className="flex items-center gap-2 px-2 py-1 rounded bg-muted/50 text-xs">
              <code className="font-mono text-[11px] text-primary">{v.variable}</code>
              <span className="text-muted-foreground">·</span>
              <Badge variant="outline" className="text-[9px] h-4 px-1">{v.type}</Badge>
              <span className="text-muted-foreground ml-auto text-[10px]">{v.description}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Custom input variables */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label className="text-xs">{t('customInputVars')}</Label>
          <Button variant="outline" size="sm" className="h-6 text-xs" onClick={addVariable}>
            <Plus className="w-3 h-3 mr-1" /> {t('add')}
          </Button>
        </div>
        {variables.map((v, idx) => (
          <div key={idx} className="border rounded-md p-2 space-y-2">
            <div className="flex items-center justify-between">
              <Input
                value={v.variable}
                onChange={(e) => updateVariable(idx, { variable: e.target.value })}
                placeholder="variable name"
                className="h-7 text-xs font-mono flex-1 mr-2"
              />
              <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => removeVariable(idx)}>
                <Trash2 className="w-3 h-3 text-destructive" />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[10px]">{t('type')}</Label>
                <Select value={v.type} onValueChange={(val) => updateVariable(idx, { type: val as InputField['type'] })}>
                  <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="text">text</SelectItem>
                    <SelectItem value="number">number</SelectItem>
                    <SelectItem value="bool">bool</SelectItem>
                    <SelectItem value="file">file</SelectItem>
                    <SelectItem value="json">json</SelectItem>
                    <SelectItem value="audio">audio</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end gap-2">
                <div className="flex items-center gap-1">
                  <Switch
                    checked={v.required}
                    onCheckedChange={(val) => updateVariable(idx, { required: val })}
                    className="scale-75"
                  />
                  <Label className="text-[10px]">{t('required')}</Label>
                </div>
              </div>
            </div>
            <Input
              value={v.label ?? ''}
              onChange={(e) => updateVariable(idx, { label: e.target.value })}
              placeholder="Display label"
              className="h-7 text-xs"
            />
          </div>
        ))}
      </div>
    </div>
  )
}

function EndNodeConfig({ config, onChange, nodeId }: ConfigProps) {
  const t = useTranslations("dashboard.workflowEditor")
  const outputs = (config.outputs as Array<{ variable: string; source: ValueSelector | null }>) ?? []

  const addOutput = () => {
    onChange('outputs', [...outputs, { variable: `output${outputs.length + 1}`, source: null }])
  }

  const removeOutput = (idx: number) => {
    onChange('outputs', outputs.filter((_, i) => i !== idx))
  }

  return (
    <div className="space-y-3">
      <ConfigField label={t('statusCode')}>
        <Input
          type="number"
          value={(config.statusCode as number) ?? 200}
          onChange={(e) => onChange('statusCode', Number(e.target.value))}
          className="h-8 text-sm"
        />
      </ConfigField>
      <div className="flex items-center justify-between">
        <Label className="text-xs">{t('responseVars')}</Label>
        <Button variant="outline" size="sm" className="h-6 text-xs" onClick={addOutput}>
          <Plus className="w-3 h-3 mr-1" /> {t('add')}
        </Button>
      </div>
      {outputs.map((o, idx) => (
        <div key={idx} className="space-y-1.5 border rounded-md p-2">
          <div className="flex items-center gap-2">
            <Input
              value={o.variable}
              onChange={(e) => {
                const updated = outputs.map((item, i) => i === idx ? { ...item, variable: e.target.value } : item)
                onChange('outputs', updated)
              }}
              placeholder="response key"
              className="h-7 text-xs font-mono flex-1"
            />
            <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => removeOutput(idx)}>
              <Trash2 className="w-3 h-3 text-destructive" />
            </Button>
          </div>
          <VariableSelector
            value={o.source as ValueSelector | null}
            onChange={(sel) => {
              const updated = outputs.map((item, i) => i === idx ? { ...item, source: sel } : item)
              onChange('outputs', updated)
            }}
            currentNodeId={nodeId}
            placeholder="Select source variable..."
          />
        </div>
      ))}
    </div>
  )
}

function DocumentQueryConfig({ config, onChange, nodeId }: ConfigProps) {
  const tc = useTranslations("dashboard.workflowEditor.config")
  return (
    <div className="space-y-3">
      <ConfigField label={tc('collection')}>
        <Input value={(config.collection as string) ?? ''} onChange={(e) => onChange('collection', e.target.value)} className="h-8 text-sm" placeholder="e.g. player_saves" />
      </ConfigField>
      <ConfigField label={tc('userIdOptional')}>
        <VariableSelector
          value={config.userId as ValueSelector | string | null ?? null}
          onChange={(sel) => onChange('userId', sel)}
          currentNodeId={nodeId}
          filterType="text"
          placeholder="Filter by user..."
          allowLiteral
          literalPlaceholder="Type user ID..."
        />
      </ConfigField>
      <ConfigField label={tc('mode')}>
        <Select value={(config.mode as string) ?? 'query'} onValueChange={(v) => onChange('mode', v)}>
          <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="query">Query</SelectItem>
            <SelectItem value="count_only">Count Only</SelectItem>
          </SelectContent>
        </Select>
      </ConfigField>
      <ConfigField label={tc('limit')}>
        <Input type="number" value={(config.limit as number) ?? 50} onChange={(e) => onChange('limit', Number(e.target.value))} className="h-8 text-sm" />
      </ConfigField>
      <ConfigField label={tc('sortBy')}>
        <Select value={(config.sortBy as string) ?? 'newest'} onValueChange={(v) => onChange('sortBy', v)}>
          <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest</SelectItem>
            <SelectItem value="oldest">Oldest</SelectItem>
            <SelectItem value="last_updated">Last Updated</SelectItem>
          </SelectContent>
        </Select>
      </ConfigField>
    </div>
  )
}

function DocumentWriteConfig({ config, onChange, nodeId }: ConfigProps) {
  const tc = useTranslations("dashboard.workflowEditor.config")
  return (
    <div className="space-y-3">
      <ConfigField label={tc('operation')}>
        <Select value={(config.operation as string) ?? 'insert'} onValueChange={(v) => onChange('operation', v)}>
          <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="insert">Insert</SelectItem>
            <SelectItem value="update">Update</SelectItem>
            <SelectItem value="upsert">Upsert</SelectItem>
            <SelectItem value="delete">Delete</SelectItem>
          </SelectContent>
        </Select>
      </ConfigField>
      <ConfigField label={tc('collection')}>
        <Input value={(config.collection as string) ?? ''} onChange={(e) => onChange('collection', e.target.value)} className="h-8 text-sm" placeholder="e.g. player_saves" />
      </ConfigField>
      <ConfigField label={tc('docId')}>
        <VariableSelector
          value={config.docId as ValueSelector | string | null ?? null}
          onChange={(sel) => onChange('docId', sel)}
          currentNodeId={nodeId}
          filterType="text"
          placeholder="Select document ID..."
          allowLiteral
          literalPlaceholder="Type document ID..."
        />
      </ConfigField>
      <ConfigField label={tc('docKey')}>
        <VariableSelector
          value={config.docKey as ValueSelector | string | null ?? null}
          onChange={(sel) => onChange('docKey', sel)}
          currentNodeId={nodeId}
          filterType="text"
          placeholder="Select doc key..."
          allowLiteral
          literalPlaceholder="Type doc key..."
        />
      </ConfigField>
      <ConfigField label={tc('userId')}>
        <VariableSelector
          value={config.userId as ValueSelector | string | null ?? null}
          onChange={(sel) => onChange('userId', sel)}
          currentNodeId={nodeId}
          filterType="text"
          placeholder="Select user ID..."
          allowLiteral
          literalPlaceholder="Type user ID..."
        />
      </ConfigField>
      <ConfigField label={tc('data')}>
        <VariableSelector
          value={(config.data as ValueSelector) ?? null}
          onChange={(sel) => onChange('data', sel)}
          currentNodeId={nodeId}
          filterType="json"
          placeholder="Select document data..."
        />
      </ConfigField>
    </div>
  )
}

function BlobUploadConfig({ config, onChange, nodeId }: ConfigProps) {
  const tc = useTranslations("dashboard.workflowEditor.config")
  return (
    <div className="space-y-3">
      <ConfigField label={tc('file')}>
        <VariableSelector
          value={(config.file as ValueSelector) ?? null}
          onChange={(sel) => onChange('file', sel)}
          currentNodeId={nodeId}
          filterType="file"
          placeholder="Select file input..."
        />
      </ConfigField>
      <ConfigField label={tc('pathTemplate')}>
        <TemplateTextEditor
          value={(config.pathTemplate as string) ?? ''}
          onChange={(v) => onChange('pathTemplate', v)}
          currentNodeId={nodeId}
          placeholder="saves/{{#start.sys.userId#}}/file"
          minHeight="36px"
        />
      </ConfigField>
      <ConfigField label={tc('maxSize')}>
        <Input type="number" value={(config.maxSizeBytes as number) ?? ''} onChange={(e) => onChange('maxSizeBytes', e.target.value ? Number(e.target.value) : undefined)} className="h-8 text-sm" placeholder="52428800 (50MB)" />
      </ConfigField>
    </div>
  )
}

function BlobReadConfig({ config, onChange, nodeId }: ConfigProps) {
  const tc = useTranslations("dashboard.workflowEditor.config")
  return (
    <div className="space-y-3">
      <ConfigField label={tc('mode')}>
        <Select value={(config.mode as string) ?? 'list'} onValueChange={(v) => onChange('mode', v)}>
          <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="list">List</SelectItem>
            <SelectItem value="get">Get by ID</SelectItem>
          </SelectContent>
        </Select>
      </ConfigField>
      <ConfigField label={tc('blobId')}>
        <VariableSelector
          value={config.blobId as ValueSelector | string | null ?? null}
          onChange={(sel) => onChange('blobId', sel)}
          currentNodeId={nodeId}
          filterType="text"
          placeholder="Select blob ID..."
          allowLiteral
          literalPlaceholder="Type blob ID..."
        />
      </ConfigField>
      <ConfigField label={tc('prefix')}>
        <TemplateTextEditor
          value={(config.prefix as string) ?? ''}
          onChange={(v) => onChange('prefix', v)}
          currentNodeId={nodeId}
          placeholder="saves/"
          minHeight="36px"
        />
      </ConfigField>
      <ConfigField label={tc('limit')}>
        <Input type="number" value={(config.limit as number) ?? 50} onChange={(e) => onChange('limit', Number(e.target.value))} className="h-8 text-sm" />
      </ConfigField>
    </div>
  )
}

function AiChatConfig({ config, onChange, nodeId }: ConfigProps) {
  const tc = useTranslations("dashboard.workflowEditor.config")
  return (
    <div className="space-y-3">
      <ConfigField label={tc('model')}>
        <ModelSelector value={(config.model as string) ?? ''} onChange={(v) => onChange('model', v)} modelType="text" />
      </ConfigField>
      <ConfigField label={tc('systemPrompt')}>
        <TemplateTextEditor
          value={(config.systemPrompt as string) ?? ''}
          onChange={(v) => onChange('systemPrompt', v)}
          currentNodeId={nodeId}
          placeholder="You are a helpful assistant..."
        />
      </ConfigField>
      <ConfigField label={tc('userMessage')}>
        <TemplateTextEditor
          value={(config.userMessage as string) ?? ''}
          onChange={(v) => onChange('userMessage', v)}
          currentNodeId={nodeId}
          placeholder="User message with {{#start.fieldName#}} variables"
        />
      </ConfigField>
      <ConfigField label={tc('temperature')}>
        <Input type="number" step="0.1" min="0" max="2" value={(config.temperature as number) ?? 0.7} onChange={(e) => onChange('temperature', Number(e.target.value))} className="h-8 text-sm" />
      </ConfigField>
      <ConfigField label={tc('outputFormat')}>
        <Select value={(config.outputFormat as string) ?? 'text'} onValueChange={(v) => onChange('outputFormat', v)}>
          <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="text">Text</SelectItem>
            <SelectItem value="json">JSON</SelectItem>
          </SelectContent>
        </Select>
      </ConfigField>
    </div>
  )
}

function AiImageConfig({ config, onChange, nodeId }: ConfigProps) {
  const tc = useTranslations("dashboard.workflowEditor.config")
  return (
    <div className="space-y-3">
      <ConfigField label={tc('model')}>
        <ModelSelector value={(config.model as string) ?? ''} onChange={(v) => onChange('model', v)} modelType="image" />
      </ConfigField>
      <ConfigField label={tc('prompt')}>
        <TemplateTextEditor
          value={(config.prompt as string) ?? ''}
          onChange={(v) => onChange('prompt', v)}
          currentNodeId={nodeId}
          placeholder="A photo of..."
        />
      </ConfigField>
      <ConfigField label={tc('referenceImage')}>
        <VariableSelector
          value={(config.referenceImage as ValueSelector) ?? null}
          onChange={(sel) => onChange('referenceImage', sel)}
          currentNodeId={nodeId}
          filterType="file"
          placeholder="Select reference image..."
        />
      </ConfigField>
      <ConfigField label={tc('size')}>
        <Select value={(config.size as string) ?? '1024x1024'} onValueChange={(v) => onChange('size', v)}>
          <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="1024x1024">1024x1024</SelectItem>
            <SelectItem value="1024x1792">1024x1792</SelectItem>
            <SelectItem value="512x512">512x512</SelectItem>
          </SelectContent>
        </Select>
      </ConfigField>
    </div>
  )
}

function Ai3dConfig({ config, onChange, nodeId }: ConfigProps) {
  const tc = useTranslations("dashboard.workflowEditor.config")
  return (
    <div className="space-y-3">
      <ConfigField label={tc('model')}>
        <ModelSelector value={(config.model as string) ?? ''} onChange={(v) => onChange('model', v)} modelType="3d" />
      </ConfigField>
      <ConfigField label={tc('prompt')}>
        <TemplateTextEditor
          value={(config.prompt as string) ?? ''}
          onChange={(v) => onChange('prompt', v)}
          currentNodeId={nodeId}
          placeholder="3D model description..."
        />
      </ConfigField>
      <ConfigField label={tc('referenceImage')}>
        <VariableSelector
          value={(config.referenceImage as ValueSelector) ?? null}
          onChange={(sel) => onChange('referenceImage', sel)}
          currentNodeId={nodeId}
          filterType="file"
          placeholder="Select reference image..."
        />
      </ConfigField>
    </div>
  )
}

function AiTranscribeConfig({ config, onChange, nodeId }: ConfigProps) {
  const tc = useTranslations("dashboard.workflowEditor.config")
  return (
    <div className="space-y-3">
      <ConfigField label={tc('model')}>
        <ModelSelector value={(config.model as string) ?? ''} onChange={(v) => onChange('model', v)} modelType="transcribe" />
      </ConfigField>
      <ConfigField label={tc('audioSource')}>
        <VariableSelector
          value={(config.audio as ValueSelector) ?? null}
          onChange={(sel) => onChange('audio', sel)}
          currentNodeId={nodeId}
          filterType="audio"
          placeholder="Select audio input..."
        />
      </ConfigField>
      <ConfigField label={tc('language')}>
        <Input value={(config.language as string) ?? ''} onChange={(e) => onChange('language', e.target.value)} className="h-8 text-sm" placeholder="e.g. en, zh, ja" />
      </ConfigField>
    </div>
  )
}

function BillingConfig({ config, onChange, nodeId }: ConfigProps) {
  const tc = useTranslations("dashboard.workflowEditor.config")
  return (
    <div className="space-y-3">
      <ConfigField label={tc('action')}>
        <Select value={(config.action as string) ?? 'charge'} onValueChange={(v) => onChange('action', v)}>
          <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="charge">Charge</SelectItem>
            <SelectItem value="check_balance">Check Balance</SelectItem>
          </SelectContent>
        </Select>
      </ConfigField>
      <div className="px-2 py-1.5 rounded bg-muted/50 text-xs space-y-0.5">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">{tc('target')}</span>
          <span className="font-medium">{tc('autoTarget')}</span>
        </div>
        <p className="text-[10px] text-muted-foreground">
          {tc('autoTargetDesc')}
        </p>
      </div>
      <ConfigField label={tc('amountUsd')}>
        <VariableSelector
          value={config.amountUsd as ValueSelector | string | null ?? null}
          onChange={(sel) => onChange('amountUsd', sel)}
          currentNodeId={nodeId}
          filterType="number"
          placeholder="Select amount variable..."
          allowLiteral
          literalPlaceholder="e.g. 0.50"
        />
      </ConfigField>
      <ConfigField label={tc('description')}>
        <Input value={(config.description as string) ?? ''} onChange={(e) => onChange('description', e.target.value)} className="h-8 text-sm" placeholder="Transaction description" />
      </ConfigField>
    </div>
  )
}

function HttpRequestConfig({ config, onChange, nodeId }: ConfigProps) {
  const tc = useTranslations("dashboard.workflowEditor.config")
  return (
    <div className="space-y-3">
      <ConfigField label={tc('url')}>
        <TemplateTextEditor
          value={(config.url as string) ?? ''}
          onChange={(v) => onChange('url', v)}
          currentNodeId={nodeId}
          placeholder="https://api.example.com/{{#start.endpoint#}}"
          minHeight="36px"
        />
      </ConfigField>
      <ConfigField label={tc('method')}>
        <Select value={(config.method as string) ?? 'GET'} onValueChange={(v) => onChange('method', v)}>
          <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="GET">GET</SelectItem>
            <SelectItem value="POST">POST</SelectItem>
            <SelectItem value="PUT">PUT</SelectItem>
            <SelectItem value="PATCH">PATCH</SelectItem>
            <SelectItem value="DELETE">DELETE</SelectItem>
          </SelectContent>
        </Select>
      </ConfigField>
      <ConfigField label={tc('body')}>
        <VariableSelector
          value={config.body as ValueSelector | string | null ?? null}
          onChange={(sel) => onChange('body', sel)}
          currentNodeId={nodeId}
          filterType="json"
          placeholder="Select body variable..."
          allowLiteral
          literalPlaceholder='{"key": "value"}'
        />
      </ConfigField>
      <ConfigField label={tc('timeout')}>
        <Input type="number" value={(config.timeoutMs as number) ?? 10000} onChange={(e) => onChange('timeoutMs', Number(e.target.value))} className="h-8 text-sm" />
      </ConfigField>
    </div>
  )
}

function RandomConfig({ config, onChange, nodeId }: ConfigProps) {
  const tc = useTranslations("dashboard.workflowEditor.config")
  const mode = (config.mode as string) ?? 'integer'

  return (
    <div className="space-y-3">
      <ConfigField label={tc('mode')}>
        <Select value={mode} onValueChange={(v) => onChange('mode', v)}>
          <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="integer">Integer (dice roll)</SelectItem>
            <SelectItem value="number">Float</SelectItem>
            <SelectItem value="pick">Pick from array</SelectItem>
            <SelectItem value="shuffle">Shuffle array</SelectItem>
            <SelectItem value="uuid">UUID</SelectItem>
          </SelectContent>
        </Select>
      </ConfigField>
      {(mode === 'integer' || mode === 'number') && (
        <>
          <ConfigField label={tc('min')}>
            <VariableSelector
              value={config.min as ValueSelector | string | null ?? null}
              onChange={(sel) => onChange('min', sel)}
              currentNodeId={nodeId}
              filterType="number"
              placeholder="Select min..."
              allowLiteral
              literalPlaceholder="0"
            />
          </ConfigField>
          <ConfigField label={tc('max')}>
            <VariableSelector
              value={config.max as ValueSelector | string | null ?? null}
              onChange={(sel) => onChange('max', sel)}
              currentNodeId={nodeId}
              filterType="number"
              placeholder="Select max..."
              allowLiteral
              literalPlaceholder="100"
            />
          </ConfigField>
        </>
      )}
      {(mode === 'pick' || mode === 'shuffle') && (
        <ConfigField label={tc('items')}>
          <VariableSelector
            value={(config.items as ValueSelector) ?? null}
            onChange={(sel) => onChange('items', sel)}
            currentNodeId={nodeId}
            filterType="json"
            placeholder="Select array variable..."
          />
        </ConfigField>
      )}
      {mode === 'pick' && (
        <ConfigField label={tc('count')}>
          <VariableSelector
            value={config.count as ValueSelector | string | null ?? null}
            onChange={(sel) => onChange('count', sel)}
            currentNodeId={nodeId}
            filterType="number"
            placeholder="Select count..."
            allowLiteral
            literalPlaceholder="1"
          />
        </ConfigField>
      )}
    </div>
  )
}

function MathConfig({ config, onChange, nodeId }: ConfigProps) {
  const tc = useTranslations("dashboard.workflowEditor.config")
  const operation = (config.operation as string) ?? 'add'

  return (
    <div className="space-y-3">
      <ConfigField label={tc('operation')}>
        <Select value={operation} onValueChange={(v) => onChange('operation', v)}>
          <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="add">Add (a + b)</SelectItem>
            <SelectItem value="subtract">Subtract (a - b)</SelectItem>
            <SelectItem value="multiply">Multiply (a * b)</SelectItem>
            <SelectItem value="divide">Divide (a / b)</SelectItem>
            <SelectItem value="modulo">Modulo (a % b)</SelectItem>
            <SelectItem value="min">Min (a, b)</SelectItem>
            <SelectItem value="max">Max (a, b)</SelectItem>
            <SelectItem value="clamp">Clamp (a, min, max)</SelectItem>
            <SelectItem value="round">Round (a)</SelectItem>
            <SelectItem value="floor">Floor (a)</SelectItem>
            <SelectItem value="ceil">Ceil (a)</SelectItem>
            <SelectItem value="abs">Abs (a)</SelectItem>
            <SelectItem value="power">Power (a ^ b)</SelectItem>
          </SelectContent>
        </Select>
      </ConfigField>
      <ConfigField label={tc('a')}>
        <VariableSelector
          value={config.a as ValueSelector | string | null ?? null}
          onChange={(sel) => onChange('a', sel)}
          currentNodeId={nodeId}
          filterType="number"
          placeholder="Select A..."
          allowLiteral
          literalPlaceholder="0"
        />
      </ConfigField>
      {!['round', 'floor', 'ceil', 'abs'].includes(operation) && operation !== 'clamp' && (
        <ConfigField label={tc('b')}>
          <VariableSelector
            value={config.b as ValueSelector | string | null ?? null}
            onChange={(sel) => onChange('b', sel)}
            currentNodeId={nodeId}
            filterType="number"
            placeholder="Select B..."
            allowLiteral
            literalPlaceholder="0"
          />
        </ConfigField>
      )}
      {operation === 'clamp' && (
        <>
          <ConfigField label={tc('min')}>
            <VariableSelector
              value={config.min as ValueSelector | string | null ?? null}
              onChange={(sel) => onChange('min', sel)}
              currentNodeId={nodeId}
              filterType="number"
              placeholder="Select min..."
              allowLiteral
              literalPlaceholder="0"
            />
          </ConfigField>
          <ConfigField label={tc('max')}>
            <VariableSelector
              value={config.max as ValueSelector | string | null ?? null}
              onChange={(sel) => onChange('max', sel)}
              currentNodeId={nodeId}
              filterType="number"
              placeholder="Select max..."
              allowLiteral
              literalPlaceholder="100"
            />
          </ConfigField>
        </>
      )}
    </div>
  )
}

function ArrayConfig({ config, onChange, nodeId }: ConfigProps) {
  const tc = useTranslations("dashboard.workflowEditor.config")
  const operation = (config.operation as string) ?? 'length'

  return (
    <div className="space-y-3">
      <ConfigField label={tc('operation')}>
        <Select value={operation} onValueChange={(v) => onChange('operation', v)}>
          <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="length">Length</SelectItem>
            <SelectItem value="first">First</SelectItem>
            <SelectItem value="last">Last</SelectItem>
            <SelectItem value="at">At index</SelectItem>
            <SelectItem value="slice">Slice</SelectItem>
            <SelectItem value="reverse">Reverse</SelectItem>
            <SelectItem value="sort">Sort</SelectItem>
            <SelectItem value="filter_equals">Filter (equals)</SelectItem>
            <SelectItem value="pluck">Pluck field</SelectItem>
            <SelectItem value="sum">Sum</SelectItem>
            <SelectItem value="unique">Unique</SelectItem>
          </SelectContent>
        </Select>
      </ConfigField>
      <ConfigField label={tc('items')}>
        <VariableSelector
          value={(config.items as ValueSelector) ?? null}
          onChange={(sel) => onChange('items', sel)}
          currentNodeId={nodeId}
          filterType="json"
          placeholder="Select array variable..."
        />
      </ConfigField>
      {operation === 'at' && (
        <ConfigField label={tc('index')}>
          <VariableSelector
            value={config.index as ValueSelector | string | null ?? null}
            onChange={(sel) => onChange('index', sel)}
            currentNodeId={nodeId}
            filterType="number"
            placeholder="Select index..."
            allowLiteral
            literalPlaceholder="0"
          />
        </ConfigField>
      )}
      {operation === 'slice' && (
        <>
          <ConfigField label={tc('start')}>
            <VariableSelector
              value={config.start as ValueSelector | string | null ?? null}
              onChange={(sel) => onChange('start', sel)}
              currentNodeId={nodeId}
              filterType="number"
              placeholder="Select start..."
              allowLiteral
              literalPlaceholder="0"
            />
          </ConfigField>
          <ConfigField label={tc('end')}>
            <VariableSelector
              value={config.end as ValueSelector | string | null ?? null}
              onChange={(sel) => onChange('end', sel)}
              currentNodeId={nodeId}
              filterType="number"
              placeholder="Select end..."
              allowLiteral
              literalPlaceholder="10"
            />
          </ConfigField>
        </>
      )}
      {(operation === 'sort' || operation === 'filter_equals' || operation === 'pluck' || operation === 'sum' || operation === 'unique') && (
        <ConfigField label={tc('field')}>
          <Input value={(config.field as string) ?? ''} onChange={(e) => onChange('field', e.target.value)} className="h-8 text-sm" placeholder="e.g. score, name" />
        </ConfigField>
      )}
      {operation === 'sort' && (
        <ConfigField label={tc('direction')}>
          <Select value={(config.direction as string) ?? 'asc'} onValueChange={(v) => onChange('direction', v)}>
            <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="asc">Ascending</SelectItem>
              <SelectItem value="desc">Descending</SelectItem>
            </SelectContent>
          </Select>
        </ConfigField>
      )}
      {operation === 'filter_equals' && (
        <ConfigField label={tc('matchValue')}>
          <VariableSelector
            value={config.matchValue as ValueSelector | string | null ?? null}
            onChange={(sel) => onChange('matchValue', sel)}
            currentNodeId={nodeId}
            placeholder="Select or type value..."
            allowLiteral
            literalPlaceholder="value to match"
          />
        </ConfigField>
      )}
    </div>
  )
}

function ConditionConfig({ config, onChange, nodeId }: ConfigProps) {
  const t = useTranslations("dashboard.workflowEditor")
  const tc = useTranslations("dashboard.workflowEditor.config")
  const conditions = (config.conditions as Array<{
    variable: ValueSelector | null; operator: string; value: unknown; logic?: 'and' | 'or'
  }>) ?? []

  const addCondition = () => {
    onChange('conditions', [...conditions, { variable: null, operator: '==', value: '', logic: 'and' }])
  }

  const removeCondition = (idx: number) => {
    onChange('conditions', conditions.filter((_, i) => i !== idx))
  }

  const updateCondition = (idx: number, key: string, value: unknown) => {
    const updated = conditions.map((c, i) => i === idx ? { ...c, [key]: value } : c)
    onChange('conditions', updated)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="text-xs">{t('conditions')}</Label>
        <Button variant="outline" size="sm" className="h-6 text-xs" onClick={addCondition}>
          <Plus className="w-3 h-3 mr-1" /> {t('add')}
        </Button>
      </div>
      {conditions.map((c, idx) => (
        <div key={idx} className="border rounded-md p-2 space-y-2">
          {idx > 0 && (
            <Select value={c.logic ?? 'and'} onValueChange={(v) => updateCondition(idx, 'logic', v)}>
              <SelectTrigger className="h-6 text-xs w-20"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="and">AND</SelectItem>
                <SelectItem value="or">OR</SelectItem>
              </SelectContent>
            </Select>
          )}
          <div className="space-y-1.5">
            <VariableSelector
              value={(c.variable as ValueSelector) ?? null}
              onChange={(sel) => updateCondition(idx, 'variable', sel)}
              currentNodeId={nodeId}
              placeholder="Select variable..."
            />
            <div className="flex items-center gap-1">
              <Select value={c.operator} onValueChange={(v) => updateCondition(idx, 'operator', v)}>
                <SelectTrigger className="h-7 text-xs w-28"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="==">==</SelectItem>
                  <SelectItem value="!=">!=</SelectItem>
                  <SelectItem value=">">{'>'}</SelectItem>
                  <SelectItem value="<">{'<'}</SelectItem>
                  <SelectItem value=">=">{'>='}  </SelectItem>
                  <SelectItem value="<=">{'<='}</SelectItem>
                  <SelectItem value="contains">contains</SelectItem>
                  <SelectItem value="is_empty">is empty</SelectItem>
                  <SelectItem value="is_not_empty">not empty</SelectItem>
                </SelectContent>
              </Select>
              {c.operator !== 'is_empty' && c.operator !== 'is_not_empty' && (
                <Input
                  value={typeof c.value === 'string' ? c.value : JSON.stringify(c.value)}
                  onChange={(e) => updateCondition(idx, 'value', e.target.value)}
                  placeholder="value"
                  className="h-7 text-xs flex-1"
                />
              )}
              <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => removeCondition(idx)}>
                <Trash2 className="w-3 h-3 text-destructive" />
              </Button>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function TransformConfig({ config, onChange, nodeId }: ConfigProps) {
  const t = useTranslations("dashboard.workflowEditor")
  const tc = useTranslations("dashboard.workflowEditor.config")
  const outputs = (config.outputs as Array<{ variable: string; source: ValueSelector | null }>) ?? []

  const addOutput = () => {
    onChange('outputs', [...outputs, { variable: `var${outputs.length + 1}`, source: null }])
  }

  const removeOutput = (idx: number) => {
    onChange('outputs', outputs.filter((_, i) => i !== idx))
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="text-xs">{t('variables')}</Label>
        <Button variant="outline" size="sm" className="h-6 text-xs" onClick={addOutput}>
          <Plus className="w-3 h-3 mr-1" /> {t('add')}
        </Button>
      </div>
      {outputs.map((o, idx) => (
        <div key={idx} className="space-y-1.5 border rounded-md p-2">
          <div className="flex items-center gap-2">
            <Input
              value={o.variable}
              onChange={(e) => {
                const updated = outputs.map((item, i) => i === idx ? { ...item, variable: e.target.value } : item)
                onChange('outputs', updated)
              }}
              placeholder="name"
              className="h-7 text-xs font-mono flex-1"
            />
            <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => removeOutput(idx)}>
              <Trash2 className="w-3 h-3 text-destructive" />
            </Button>
          </div>
          <VariableSelector
            value={(o.source as ValueSelector) ?? null}
            onChange={(sel) => {
              const updated = outputs.map((item, i) => i === idx ? { ...item, source: sel } : item)
              onChange('outputs', updated)
            }}
            currentNodeId={nodeId}
            placeholder="Select source..."
          />
        </div>
      ))}
    </div>
  )
}
