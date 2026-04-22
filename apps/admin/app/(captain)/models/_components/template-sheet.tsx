"use client"

import * as React from "react"
import { Controller } from "react-hook-form"
import {
  Badge,
  Button,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  I18nInput,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Switch,
  stringifyI18nValue,
} from "@playkit/ui"
import { Loader2, Sparkles, AlertTriangle, CheckCircle2, Search, X } from "lucide-react"
import { toast } from "sonner"
import { FormSheet } from "./form-sheet"
import {
  CreateTemplateSchema,
  UpdateTemplateSchema,
  type CreateTemplateInput,
  type UpdateTemplateInput,
} from "../_schemas"
import {
  createTemplateAction,
  refreshModelsDevSnapshotAction,
  updateTemplateAction,
} from "../_actions"
import {
  MODEL_TYPE_LABEL,
  type KeyMeta,
  type ModelGroupRow,
  type ProviderMeta,
  type TemplateRow,
} from "../_types"

// Subset of lookup endpoint response that we consume. Route returns more fields
// than we use here — we only model the ones driving UI decisions.
type MappedUpstreamModel = {
  id: string
  name: string
  family: string | null
  providerId: string
  providerName: string
  inputCostPerMtok: number
  outputCostPerMtok: number
  contextWindow: number | null
  maxOutputTokens: number | null
  supportsReasoning: boolean
  supportsToolCall: boolean
  supportsStructuredOutput: boolean
  modalities: { input: string[]; output: string[] }
  attachment: boolean
  temperature: boolean
  openWeights: boolean
  knowledge: string | null
  releaseDate: string | null
  lastUpdated: string | null
}
type MatchRef = { id: string; name: string; providerId: string; providerName: string }
type LookupResponse = {
  found: boolean
  primary: MappedUpstreamModel | null
  matches: MatchRef[]
  approximate: MatchRef[]
}

type UpstreamState =
  | { kind: "idle" }
  | { kind: "querying" }
  | { kind: "pinned"; upstream: MappedUpstreamModel }
  | { kind: "exact"; upstream: MappedUpstreamModel; matches: MatchRef[] }
  | { kind: "multiple"; candidates: MatchRef[] }
  | { kind: "approximate"; candidates: MatchRef[]; query: string }
  | { kind: "no-match"; query: string }
  | { kind: "error"; message: string }

type CreateProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: "create"
  providers: ProviderMeta[]
  groups: ModelGroupRow[]
  keys: KeyMeta[]
  presetGroupId?: string
}

type EditProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: "edit"
  providers: ProviderMeta[]
  groups: ModelGroupRow[]
  initial: TemplateRow
  keys: KeyMeta[]
}

type Props = CreateProps | EditProps

export function TemplateSheet(props: Props) {
  if (props.mode === "create") return <CreateForm {...props} />
  return <EditForm {...props} />
}

function CreateForm({ open, onOpenChange, providers, groups, keys, presetGroupId }: CreateProps) {
  return (
    <FormSheet<CreateTemplateInput, { templateId: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="创建平台模型模板"
      description="新增一个 Provider + 实际模型的组合，作为模型组或独立的平台模型。"
      schema={CreateTemplateSchema}
      defaultValues={{
        modelName: "",
        correspondingModelName: "",
        provider: "",
        baseUrl: "",
        modelType: "text",
        series: "",
        keyType: "direct",
        apiKey: "",
        keyReference: "",
        billingEnabled: true,
        billingMode: "token",
        usdCostPerCall: 0.01,
        inputCostUsdPerMtok: 0.002,
        outputCostUsdPerMtok: 0.01,
        groupId: presetGroupId ?? "",
        weight: 100,
        modelDescription: "",
        icon: "",
        contextWindow: null,
        maxOutputTokens: null,
        supportsReasoning: false,
        supportsToolCall: false,
        supportsStructuredOutput: false,
        isMultimodalTextModel: false,
        isRecommended: false,
        speed: null,
        modelsDevProviderId: null,
        modelsDevModelId: null,
      }}
      action={createTemplateAction}
      successToast="平台模板已创建"
      submitLabel="创建"
    >
      {(form) => (
        <TemplateSheetBody
          form={form}
          providers={providers}
          groups={groups}
          keys={keys}
          mode="create"
          templateId={null}
        />
      )}
    </FormSheet>
  )
}

function EditForm({ open, onOpenChange, providers, groups, initial, keys }: EditProps) {
  return (
    <FormSheet<UpdateTemplateInput, { templateId: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="编辑平台模型模板"
      description={`${initial.modelName} · ${initial.provider}`}
      schema={UpdateTemplateSchema}
      defaultValues={{
        templateId: initial.id,
        modelName: initial.modelName,
        correspondingModelName: initial.correspondingModelName,
        provider: initial.provider,
        baseUrl: initial.baseUrl ?? "",
        modelType: (initial.modelType as "text" | "image" | "transcription" | "3d") ?? "text",
        series: initial.series ?? "",
        keyType: initial.keyType ?? "direct",
        apiKey: "",
        keyReference: initial.keyReference ?? "",
        billingEnabled: initial.billingEnabled,
        billingMode: (initial.billingMode as "token" | "call" | "hybrid") ?? "token",
        usdCostPerCall: initial.usdCostPerCall,
        inputCostUsdPerMtok: initial.inputCostUsdPerMtok,
        outputCostUsdPerMtok: initial.outputCostUsdPerMtok,
        groupId: initial.groupId ?? "",
        weight: initial.weight ?? 100,
        modelDescription: initial.modelDescription ?? "",
        icon: initial.icon ?? "",
        contextWindow: initial.contextWindow,
        maxOutputTokens: initial.maxOutputTokens,
        supportsReasoning: initial.supportsReasoning,
        supportsToolCall: initial.supportsToolCall,
        supportsStructuredOutput: initial.supportsStructuredOutput,
        isMultimodalTextModel: initial.isMultimodalTextModel,
        isRecommended: initial.isRecommended,
        speed: initial.speed,
        modelsDevProviderId: initial.modelsDevProviderId,
        modelsDevModelId: initial.modelsDevModelId,
      }}
      action={updateTemplateAction}
      successToast="平台模板已更新"
      submitLabel="保存"
    >
      {(form) => (
        <TemplateSheetBody
          form={form}
          providers={providers}
          groups={groups}
          keys={keys}
          mode="edit"
          templateId={initial.id}
        />
      )}
    </FormSheet>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FormApi = any

type BodyProps = {
  form: FormApi
  providers: ProviderMeta[]
  groups?: ModelGroupRow[]
  keys?: KeyMeta[]
  mode: "create" | "edit"
  templateId: string | null
}

function TemplateSheetBody({ form, providers, groups, keys = [], mode, templateId }: BodyProps) {
  const selectedProviderKey = form.watch("provider")
  const isNative = providers.find((p: ProviderMeta) => p.key === selectedProviderKey)?.native
  const modelType = form.watch("modelType") as string
  const isLLM = modelType === "text"

  React.useEffect(() => {
    const p = providers.find((pr: ProviderMeta) => pr.key === selectedProviderKey)
    if (p) form.setValue("baseUrl", p.baseUrl)
  }, [selectedProviderKey, providers, form])

  // Clear LLM-only fields and demote billingMode when switching away from text.
  // Direction-gated on text → non-text so that flipping back doesn't mark unrelated
  // false toggles dirty.
  const prevModelType = React.useRef(modelType)
  React.useEffect(() => {
    if (prevModelType.current === "text" && modelType !== "text") {
      form.setValue("contextWindow", null, { shouldDirty: true })
      form.setValue("maxOutputTokens", null, { shouldDirty: true })
      form.setValue("supportsReasoning", false, { shouldDirty: true })
      form.setValue("supportsToolCall", false, { shouldDirty: true })
      form.setValue("supportsStructuredOutput", false, { shouldDirty: true })
      form.setValue("isMultimodalTextModel", false, { shouldDirty: true })
      form.setValue("modelsDevProviderId", null, { shouldDirty: true })
      form.setValue("modelsDevModelId", null, { shouldDirty: true })
      const bm = form.getValues("billingMode")
      if (bm === "token" || bm === "hybrid") {
        form.setValue("billingMode", "call", { shouldDirty: true })
      }
    }
    prevModelType.current = modelType
  }, [modelType, form])

  // Upstream lookup state (models.dev). See plan §B (i)-(iii).
  const [upstreamState, setUpstreamState] = React.useState<UpstreamState>({ kind: "idle" })
  const correspondingModelName = form.watch("correspondingModelName")
  const pinnedProviderId = form.watch("modelsDevProviderId") as string | null | undefined
  const pinnedModelId = form.watch("modelsDevModelId") as string | null | undefined

  const fireLookup = React.useCallback(async () => {
    if (!isLLM) {
      setUpstreamState({ kind: "idle" })
      return
    }
    if (pinnedProviderId && pinnedModelId) {
      setUpstreamState({ kind: "querying" })
      try {
        const params = new URLSearchParams({
          providerId: pinnedProviderId,
          modelId: pinnedModelId,
          pinned: "1",
        })
        const res = await fetch(`/api/admin/models-dev/lookup?${params}`)
        const data = (await res.json()) as LookupResponse
        if (data.found && data.primary) {
          setUpstreamState({ kind: "pinned", upstream: data.primary })
        } else {
          setUpstreamState({
            kind: "error",
            message: `锚定的 models.dev 模型 ${pinnedProviderId}/${pinnedModelId} 已不存在`,
          })
        }
      } catch (err) {
        setUpstreamState({ kind: "error", message: "models.dev 查询失败" })
        console.error("[models.dev] pinned lookup failed", err)
      }
      return
    }

    const query = (correspondingModelName ?? "").trim()
    if (!query) {
      setUpstreamState({ kind: "idle" })
      return
    }

    setUpstreamState({ kind: "querying" })
    try {
      const params = new URLSearchParams({ model: query })
      if (selectedProviderKey) params.set("provider", selectedProviderKey)
      const res = await fetch(`/api/admin/models-dev/lookup?${params}`)
      const data = (await res.json()) as LookupResponse
      if (data.primary && data.matches.length === 1) {
        setUpstreamState({ kind: "exact", upstream: data.primary, matches: data.matches })
      } else if (data.primary && data.matches.length > 1) {
        setUpstreamState({ kind: "multiple", candidates: data.matches })
      } else if (data.approximate.length > 0) {
        setUpstreamState({ kind: "approximate", candidates: data.approximate, query })
      } else {
        setUpstreamState({ kind: "no-match", query })
      }
    } catch (err) {
      setUpstreamState({ kind: "error", message: "models.dev 查询失败" })
      console.error("[models.dev] lookup failed", err)
    }
  }, [isLLM, pinnedProviderId, pinnedModelId, correspondingModelName, selectedProviderKey])

  // Debounced auto-trigger on the watched inputs.
  React.useEffect(() => {
    const handle = setTimeout(() => {
      void fireLookup()
    }, 300)
    return () => clearTimeout(handle)
  }, [fireLookup])

  const upstream: MappedUpstreamModel | null =
    upstreamState.kind === "pinned" || upstreamState.kind === "exact"
      ? upstreamState.upstream
      : null

  const pinTo = (m: MatchRef) => {
    form.setValue("modelsDevProviderId", m.providerId, { shouldDirty: true })
    form.setValue("modelsDevModelId", m.id, { shouldDirty: true })
  }

  const unpin = () => {
    form.setValue("modelsDevProviderId", null, { shouldDirty: true })
    form.setValue("modelsDevModelId", null, { shouldDirty: true })
  }

  const applyAllUpstream = () => {
    if (!upstream) return
    form.setValue("contextWindow", upstream.contextWindow, { shouldDirty: true })
    form.setValue("maxOutputTokens", upstream.maxOutputTokens, { shouldDirty: true })
    form.setValue("supportsReasoning", upstream.supportsReasoning, { shouldDirty: true })
    form.setValue("supportsToolCall", upstream.supportsToolCall, { shouldDirty: true })
    form.setValue("supportsStructuredOutput", upstream.supportsStructuredOutput, { shouldDirty: true })
    if (form.getValues("billingEnabled")) {
      form.setValue("inputCostUsdPerMtok", upstream.inputCostPerMtok, { shouldDirty: true })
      form.setValue("outputCostUsdPerMtok", upstream.outputCostPerMtok, { shouldDirty: true })
    }
    if (upstream.family && !form.getValues("series")) {
      form.setValue("series", upstream.family, { shouldDirty: true })
    }
  }

  const refreshSnapshot = async () => {
    if (!templateId) return
    if (!pinnedProviderId || !pinnedModelId) {
      toast.error("请先锚定一个 models.dev 模型")
      return
    }
    const r = await refreshModelsDevSnapshotAction({ templateId })
    if (r.ok) {
      toast.success("快照已刷新")
    } else {
      toast.error(r.message ?? "刷新失败")
    }
  }

  return (
    <div className="space-y-5">
      <Section title="基础信息">
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <FormField
            control={form.control}
            name="modelName"
            render={({ field }: { field: FormApi }) => (
              <FormItem>
                <FormLabel className="text-xs text-muted-foreground">模型名称</FormLabel>
                <FormControl>
                  <Input className="h-8" placeholder="内部模型名称，例：gpt-4o" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="correspondingModelName"
            render={({ field }: { field: FormApi }) => (
              <FormItem>
                <FormLabel className="text-xs text-muted-foreground">Provider 实际模型名</FormLabel>
                <FormControl>
                  <Input className="h-8" placeholder="Provider 接受的模型 ID" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="provider"
            render={({ field }: { field: FormApi }) => (
              <FormItem>
                <FormLabel className="text-xs text-muted-foreground">Provider</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="h-8">
                      <SelectValue placeholder="选择 Provider" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {providers.map((p) => (
                      <SelectItem key={p.key} value={p.key}>
                        {p.name}（{p.key}）
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="modelType"
            render={({ field }: { field: FormApi }) => (
              <FormItem>
                <FormLabel className="text-xs text-muted-foreground">模型类型</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="h-8">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {Object.entries(MODEL_TYPE_LABEL).map(([v, label]) => (
                      <SelectItem key={v} value={v}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="series"
            render={({ field }: { field: FormApi }) => (
              <FormItem className="col-span-2">
                <FormLabel className="text-xs text-muted-foreground">系列</FormLabel>
                <FormControl>
                  <Input className="h-8" placeholder="gpt-4o / glm-4.5" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </Section>

      {isLLM && (
      <Section title="模型规格">
        <ModelsDevSummary
          state={upstreamState}
          onPin={pinTo}
          onUnpin={unpin}
          onApplyAll={applyAllUpstream}
          onRefresh={fireLookup}
          onRefreshSnapshot={templateId ? refreshSnapshot : undefined}
          billingEnabled={Boolean(form.watch("billingEnabled"))}
          currentValues={{
            contextWindow: form.watch("contextWindow"),
            maxOutputTokens: form.watch("maxOutputTokens"),
            inputCostUsdPerMtok: Number(form.watch("inputCostUsdPerMtok") ?? 0),
            outputCostUsdPerMtok: Number(form.watch("outputCostUsdPerMtok") ?? 0),
            supportsReasoning: Boolean(form.watch("supportsReasoning")),
            supportsToolCall: Boolean(form.watch("supportsToolCall")),
            supportsStructuredOutput: Boolean(form.watch("supportsStructuredOutput")),
          }}
        />
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <UpstreamSyncField
            form={form}
            name="contextWindow"
            label="上下文窗口 (tokens)"
            upstreamValue={upstream?.contextWindow ?? null}
            format={(v) => (typeof v === "number" ? formatK(v) : "—")}
            render={({ field }: { field: FormApi }) => (
              <Input
                className="h-8"
                type="number"
                min={0}
                placeholder="128000"
                value={field.value ?? ""}
                onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
              />
            )}
          />
          <UpstreamSyncField
            form={form}
            name="maxOutputTokens"
            label="最大输出 tokens"
            upstreamValue={upstream?.maxOutputTokens ?? null}
            format={(v) => (typeof v === "number" ? formatK(v) : "—")}
            render={({ field }: { field: FormApi }) => (
              <Input
                className="h-8"
                type="number"
                min={0}
                placeholder="16384"
                value={field.value ?? ""}
                onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
              />
            )}
          />
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-2">
          <UpstreamSyncField
            form={form}
            name="supportsReasoning"
            label="支持推理"
            upstreamValue={upstream?.supportsReasoning ?? null}
            format={(v) => (v ? "开" : "关")}
            inline
            render={({ field }: { field: FormApi }) => (
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            )}
          />
          <UpstreamSyncField
            form={form}
            name="supportsToolCall"
            label="支持工具调用"
            upstreamValue={upstream?.supportsToolCall ?? null}
            format={(v) => (v ? "开" : "关")}
            inline
            render={({ field }: { field: FormApi }) => (
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            )}
          />
          <UpstreamSyncField
            form={form}
            name="supportsStructuredOutput"
            label="支持结构化输出"
            upstreamValue={upstream?.supportsStructuredOutput ?? null}
            format={(v) => (v ? "开" : "关")}
            inline
            render={({ field }: { field: FormApi }) => (
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            )}
          />
          <FormField
            control={form.control}
            name="isMultimodalTextModel"
            render={({ field }: { field: FormApi }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
                <div>
                  <FormLabel className="!mt-0 text-xs">多模态文本模型</FormLabel>
                  <p className="text-[11px] text-muted-foreground">文本 API 输出图像，如 GPT-4o</p>
                </div>
              </FormItem>
            )}
          />
        </div>
      </Section>
      )}

      <Section title="连接密钥">
        <ConnectionFields form={form} isNative={isNative} keys={keys} selectedProvider={selectedProviderKey} mode={mode} />
      </Section>

      <Section title="计费">
        <BillingFields form={form} upstream={upstream} isLLM={isLLM} />
      </Section>

      <Section title="展示与分组">
        <DisplayFields form={form} groups={groups} />
      </Section>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-sm font-semibold">{title}</h3>
      <Separator className="my-3" />
      {children}
    </section>
  )
}

function formatK(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${Math.round(n / 1000)}K`
  return String(n)
}

function formatCost(n: number): string {
  return `$${n.toFixed(n < 1 ? 3 : 2)}`
}

type SyncFieldRenderArg = { field: FormApi }

type UpstreamSyncFieldProps<T> = {
  form: FormApi
  name: string
  label: string
  upstreamValue: T | null | undefined
  format: (v: T) => string
  render: (arg: SyncFieldRenderArg) => React.ReactNode
  inline?: boolean
}

function UpstreamSyncField<T>({
  form,
  name,
  label,
  upstreamValue,
  format,
  render,
  inline,
}: UpstreamSyncFieldProps<T>) {
  const current = form.watch(name)
  const hasUpstream = upstreamValue !== null && upstreamValue !== undefined
  const differs = hasUpstream && current !== upstreamValue

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }: { field: FormApi }) => (
        <FormItem className={inline ? "flex items-center gap-2" : undefined}>
          <div className="flex items-center gap-1.5">
            <FormLabel className={`text-xs ${inline ? "!mt-0" : "text-muted-foreground"}`}>{label}</FormLabel>
            {hasUpstream && differs && (
              <button
                type="button"
                onClick={() => form.setValue(name, upstreamValue, { shouldDirty: true })}
                className="inline-flex items-center gap-0.5 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-800"
                title="从 models.dev 填充"
              >
                <Sparkles className="h-3 w-3" />
                {format(upstreamValue as T)}
              </button>
            )}
            {hasUpstream && !differs && (
              <CheckCircle2 className="h-3 w-3 text-muted-foreground" aria-label="已同步" />
            )}
          </div>
          <FormControl>{render({ field })}</FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

type SummaryValues = {
  contextWindow: number | null
  maxOutputTokens: number | null
  inputCostUsdPerMtok: number
  outputCostUsdPerMtok: number
  supportsReasoning: boolean
  supportsToolCall: boolean
  supportsStructuredOutput: boolean
}

function ModelsDevSummary({
  state,
  onPin,
  onUnpin,
  onApplyAll,
  onRefresh,
  onRefreshSnapshot,
  billingEnabled,
  currentValues,
}: {
  state: UpstreamState
  onPin: (m: MatchRef) => void
  onUnpin: () => void
  onApplyAll: () => void
  onRefresh: () => void
  onRefreshSnapshot?: () => void
  billingEnabled: boolean
  currentValues: SummaryValues
}) {
  const driftCount = React.useMemo(() => {
    const up =
      state.kind === "pinned" || state.kind === "exact" ? state.upstream : null
    if (!up) return 0
    let n = 0
    if (currentValues.contextWindow !== up.contextWindow) n++
    if (currentValues.maxOutputTokens !== up.maxOutputTokens) n++
    if (billingEnabled) {
      if (currentValues.inputCostUsdPerMtok !== up.inputCostPerMtok) n++
      if (currentValues.outputCostUsdPerMtok !== up.outputCostPerMtok) n++
    }
    if (currentValues.supportsReasoning !== up.supportsReasoning) n++
    if (currentValues.supportsToolCall !== up.supportsToolCall) n++
    if (currentValues.supportsStructuredOutput !== up.supportsStructuredOutput) n++
    return n
  }, [state, currentValues, billingEnabled])

  const base = "rounded-md border px-3 py-2 text-sm flex items-center gap-2 flex-wrap"

  if (state.kind === "idle") {
    return (
      <div className={`${base} border-dashed text-muted-foreground`}>
        <Sparkles className="h-4 w-4" />
        <span>填写 Provider 实际模型名以自动查询 models.dev</span>
      </div>
    )
  }

  if (state.kind === "querying") {
    return (
      <div className={`${base} border-dashed text-muted-foreground`}>
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>查询 models.dev…</span>
      </div>
    )
  }

  if (state.kind === "error") {
    return (
      <div className={`${base} border-destructive/40 text-destructive`}>
        <AlertTriangle className="h-4 w-4" />
        <span>{state.message}</span>
        <Button type="button" size="sm" variant="outline" className="ml-auto h-7" onClick={onRefresh}>
          重试
        </Button>
      </div>
    )
  }

  if (state.kind === "pinned" || state.kind === "exact") {
    const up = state.upstream
    return (
      <div className={`${base} border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/30 dark:border-emerald-800`}>
        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        <span className="font-medium">
          {state.kind === "pinned" ? "已锚定 " : ""}models.dev: {up.providerId}/{up.id}
        </span>
        <span className="text-xs text-muted-foreground">· {up.providerName}</span>
        {driftCount > 0 && (
          <Badge variant="outline" className="border-amber-400 text-amber-900 dark:text-amber-200">
            {driftCount} 处差异
          </Badge>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          {driftCount > 0 && (
            <Button type="button" size="sm" variant="outline" className="h-7" onClick={onApplyAll}>
              全部同步
            </Button>
          )}
          {onRefreshSnapshot && (
            <Button type="button" size="sm" variant="outline" className="h-7" onClick={onRefreshSnapshot}>
              刷新快照
            </Button>
          )}
          {state.kind === "pinned" && (
            <Button type="button" size="sm" variant="ghost" className="h-7" onClick={onUnpin}>
              解除锚定
            </Button>
          )}
        </div>
      </div>
    )
  }

  if (state.kind === "multiple") {
    return (
      <div className={`${base} border-amber-400 bg-amber-50/50 dark:bg-amber-950/30`}>
        <AlertTriangle className="h-4 w-4 text-amber-700" />
        <span className="font-medium">{state.candidates.length} 个同名匹配，请选择并锚定：</span>
        <Select onValueChange={(id) => {
          const m = state.candidates.find((c) => c.id === id)
          if (m) onPin(m)
        }}>
          <SelectTrigger className="h-7 flex-1 min-w-[240px]">
            <SelectValue placeholder="选择一个上游模型…" />
          </SelectTrigger>
          <SelectContent>
            {state.candidates.map((m) => (
              <SelectItem key={`${m.providerId}/${m.id}`} value={m.id}>
                {m.providerName} / {m.id}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    )
  }

  if (state.kind === "approximate") {
    return (
      <div className={`${base} border-dashed text-muted-foreground`}>
        <Search className="h-4 w-4" />
        <span>未精确匹配 <code className="px-1 bg-muted rounded">{state.query}</code>，{state.candidates.length} 个近似：</span>
        <Select onValueChange={(id) => {
          const m = state.candidates.find((c) => c.id === id)
          if (m) onPin(m)
        }}>
          <SelectTrigger className="h-7 flex-1 min-w-[240px]">
            <SelectValue placeholder="选择一个近似项锚定…" />
          </SelectTrigger>
          <SelectContent>
            {state.candidates.map((m) => (
              <SelectItem key={`${m.providerId}/${m.id}`} value={m.id}>
                {m.providerName} / {m.id}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    )
  }

  // no-match
  return (
    <div className={`${base} border-dashed text-muted-foreground`}>
      <X className="h-4 w-4" />
      <span>未找到 <code className="px-1 bg-muted rounded">{state.query}</code></span>
      <Button type="button" size="sm" variant="ghost" className="ml-auto h-7" onClick={onRefresh}>
        重试
      </Button>
    </div>
  )
}

function ConnectionFields({
  form,
  isNative,
  keys,
  selectedProvider,
  mode,
}: {
  form: FormApi
  isNative?: boolean
  keys: KeyMeta[]
  selectedProvider: string
  mode: string
}) {
  const watchedKeyType = form.watch("keyType")
  const filteredKeys = keys.filter((k) => !selectedProvider || k.provider === selectedProvider)
  return (
    <div className="space-y-3">
      <FormField
        control={form.control}
        name="baseUrl"
        render={({ field }: { field: FormApi }) => (
          <FormItem>
            <FormLabel className="text-xs text-muted-foreground">
              Base URL{isNative ? "（Native Provider）" : ""}
            </FormLabel>
            <FormControl>
              <Input className="h-8" placeholder="https://api.example.com/v1/" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="keyType"
        render={({ field }: { field: FormApi }) => (
          <FormItem>
            <FormLabel className="text-xs text-muted-foreground">密钥方式</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger className="h-8">
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="direct">直接填写 API Key</SelectItem>
                <SelectItem value="reference">引用密钥库</SelectItem>
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
      {watchedKeyType === "direct" && (
        <FormField
          control={form.control}
          name="apiKey"
          render={({ field }: { field: FormApi }) => (
            <FormItem>
              <FormLabel className="text-xs text-muted-foreground">
                API Key{mode === "edit" ? "（留空保持不变）" : ""}
              </FormLabel>
              <FormControl>
                <Input className="h-8" type="password" placeholder="sk-…" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
      {watchedKeyType === "reference" && (
        <FormField
          control={form.control}
          name="keyReference"
          render={({ field }: { field: FormApi }) => (
            <FormItem>
              <FormLabel className="text-xs text-muted-foreground">引用密钥库</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="h-8">
                    <SelectValue placeholder="选择密钥" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {filteredKeys.map((k) => (
                    <SelectItem key={k.id} value={`${k.provider}:${k.keyName}`}>
                      {k.provider}:{k.keyName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </div>
  )
}

function BillingFields({
  form,
  upstream,
  isLLM,
}: {
  form: FormApi
  upstream: MappedUpstreamModel | null
  isLLM: boolean
}) {
  const billingOn = form.watch("billingEnabled")
  const billingMode = form.watch("billingMode")
  return (
    <div className="space-y-3">
      <FormField
        control={form.control}
        name="billingEnabled"
        render={({ field }: { field: FormApi }) => (
          <FormItem className="flex items-center gap-2">
            <FormControl>
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            </FormControl>
            <FormLabel className="!mt-0 text-xs">启用计费</FormLabel>
          </FormItem>
        )}
      />
      {billingOn && (
        <>
          <FormField
            control={form.control}
            name="billingMode"
            render={({ field }: { field: FormApi }) => (
              <FormItem>
                <FormLabel className="text-xs text-muted-foreground">计费模式</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="h-8">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {isLLM && <SelectItem value="token">按 token</SelectItem>}
                    <SelectItem value="call">按调用</SelectItem>
                    {isLLM && <SelectItem value="hybrid">混合</SelectItem>}
                  </SelectContent>
                </Select>
              </FormItem>
            )}
          />
          <div className="grid grid-cols-3 gap-x-4 gap-y-3">
            {(billingMode === "call" || billingMode === "hybrid") && (
              <FormField
                control={form.control}
                name="usdCostPerCall"
                render={({ field }: { field: FormApi }) => (
                  <FormItem>
                    <FormLabel className="text-xs text-muted-foreground">每次调用 USD</FormLabel>
                    <FormControl>
                      <Input className="h-8" type="number" step="0.0001" min={0} {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
            )}
            {(billingMode === "token" || billingMode === "hybrid") && (
              <>
                <UpstreamSyncField
                  form={form}
                  name="inputCostUsdPerMtok"
                  label="输入 USD/Mtok"
                  upstreamValue={upstream?.inputCostPerMtok ?? null}
                  format={(v) => (typeof v === "number" ? formatCost(v) : "—")}
                  render={({ field }: { field: FormApi }) => (
                    <Input className="h-8" type="number" step="0.0001" min={0} {...field} />
                  )}
                />
                <UpstreamSyncField
                  form={form}
                  name="outputCostUsdPerMtok"
                  label="输出 USD/Mtok"
                  upstreamValue={upstream?.outputCostPerMtok ?? null}
                  format={(v) => (typeof v === "number" ? formatCost(v) : "—")}
                  render={({ field }: { field: FormApi }) => (
                    <Input className="h-8" type="number" step="0.0001" min={0} {...field} />
                  )}
                />
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function DisplayFields({ form, groups }: { form: FormApi; groups?: ModelGroupRow[] }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <FormField
          control={form.control}
          name="isRecommended"
          render={({ field }: { field: FormApi }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
              <FormLabel className="!mt-0 text-xs">推荐模型</FormLabel>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="speed"
          render={({ field }: { field: FormApi }) => (
            <FormItem>
              <FormLabel className="text-xs text-muted-foreground">速度评级（1–5）</FormLabel>
              <Select
                value={field.value != null ? String(field.value) : "__none__"}
                onValueChange={(v) => field.onChange(v === "__none__" ? null : Number(v))}
              >
                <FormControl>
                  <SelectTrigger className="h-8">
                    <SelectValue placeholder="未评级" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="__none__">未评级</SelectItem>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {"★".repeat(n)}
                      {"☆".repeat(5 - n)} ({n})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormItem>
          )}
        />
      </div>
      {groups ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <FormField
            control={form.control}
            name="groupId"
            render={({ field }: { field: FormApi }) => (
              <FormItem>
                <FormLabel className="text-xs text-muted-foreground">所属模型组</FormLabel>
                <Select
                  value={field.value === "" ? "__none__" : field.value}
                  onValueChange={(v) => field.onChange(v === "__none__" ? "" : v)}
                >
                  <FormControl>
                    <SelectTrigger className="h-8">
                      <SelectValue placeholder="不加入模型组" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="__none__">独立模板</SelectItem>
                    {groups.map((g) => (
                      <SelectItem key={g.groupId} value={g.groupId}>
                        {g.modelName}（{g.modelType}）
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="weight"
            render={({ field }: { field: FormApi }) => (
              <FormItem>
                <FormLabel className="text-xs text-muted-foreground">组内权重（0–1000）</FormLabel>
                <FormControl>
                  <Input className="h-8" type="number" min={0} max={1000} {...field} />
                </FormControl>
              </FormItem>
            )}
          />
        </div>
      ) : null}
      <FormField
        control={form.control}
        name="icon"
        render={({ field }: { field: FormApi }) => (
          <FormItem>
            <FormLabel className="text-xs text-muted-foreground">图标 URL（可选）</FormLabel>
            <FormControl>
              <Input className="h-8" {...field} />
            </FormControl>
          </FormItem>
        )}
      />
      <Controller
        control={form.control}
        name="modelDescription"
        render={({ field }: { field: FormApi }) => (
          <I18nInput
            label="模型描述"
            value={field.value ?? ""}
            onChange={(v) => {
              const hasContent = Object.values(v).some(
                (s) => typeof s === "string" && s.trim(),
              )
              field.onChange(hasContent ? stringifyI18nValue(v) : "")
            }}
            multiline
            rows={2}
          />
        )}
      />
    </div>
  )
}
