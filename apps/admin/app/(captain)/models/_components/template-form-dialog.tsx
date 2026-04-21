"use client"

import * as React from "react"
import {
  Badge,
  Button,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import { Loader2, Search, Sparkles } from "lucide-react"
import {
  CreateTemplateSchema,
  UpdateTemplateSchema,
  type CreateTemplateInput,
  type UpdateTemplateInput,
} from "../_schemas"
import { createTemplateAction, updateTemplateAction } from "../_actions"
import {
  MODEL_TYPE_LABEL,
  type KeyMeta,
  type ModelGroupRow,
  type ModelsDevLookupResult,
  type ProviderMeta,
  type TemplateRow,
} from "../_types"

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

export function TemplateFormDialog(props: Props) {
  if (props.mode === "create") return <CreateForm {...props} />
  return <EditForm {...props} />
}

function CreateForm({ open, onOpenChange, providers, groups, keys, presetGroupId }: CreateProps) {
  return (
    <FormDialog<CreateTemplateInput, { templateId: string }>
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
      }}
      action={createTemplateAction}
      successToast="平台模板已创建"
      submitLabel="创建"
      className="sm:max-w-3xl"
    >
      {(form) => <TemplateFormBody form={form} providers={providers} groups={groups} keys={keys} mode="create" />}
    </FormDialog>
  )
}

function EditForm({ open, onOpenChange, providers, groups, initial, keys }: EditProps) {
  return (
    <FormDialog<UpdateTemplateInput, { templateId: string }>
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
        modelType:
          (initial.modelType as "text" | "image" | "transcription" | "3d") ?? "text",
        series: initial.series ?? "",
        keyType: initial.keyType ?? "direct",
        apiKey: "",
        keyReference: initial.keyReference ?? "",
        billingEnabled: initial.billingEnabled,
        billingMode:
          (initial.billingMode as "token" | "call" | "hybrid") ?? "token",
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
      }}
      action={updateTemplateAction}
      successToast="平台模板已更新"
      submitLabel="保存"
      className="sm:max-w-3xl"
    >
      {(form) => (
        <TemplateFormBody form={form} providers={providers} groups={groups} keys={keys} mode="edit" />
      )}
    </FormDialog>
  )
}

type FormBodyProps = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  form: any
  providers: ProviderMeta[]
  groups?: ModelGroupRow[]
  keys?: KeyMeta[]
  mode: "create" | "edit"
}

function TemplateFormBody({ form, providers, groups, keys = [], mode }: FormBodyProps) {
  const selectedProviderKey = form.watch("provider")
  const isNative = providers.find((p: ProviderMeta) => p.key === selectedProviderKey)?.native

  React.useEffect(() => {
    const p = providers.find((pr: ProviderMeta) => pr.key === selectedProviderKey)
    if (p) form.setValue("baseUrl", p.baseUrl)
  }, [selectedProviderKey, providers, form])

  return (
    <Tabs defaultValue="basic" className="w-full">
      <TabsList className="w-full">
        <TabsTrigger value="basic" className="flex-1">基础信息</TabsTrigger>
        <TabsTrigger value="spec" className="flex-1">模型规格</TabsTrigger>
        <TabsTrigger value="connection" className="flex-1">连接密钥</TabsTrigger>
        <TabsTrigger value="billing" className="flex-1">计费</TabsTrigger>
        <TabsTrigger value="display" className="flex-1">展示分组</TabsTrigger>
      </TabsList>

      <TabsContent value="basic" className="space-y-4 pt-4">
        <BasicInfoFields form={form} providers={providers} />
        <ModelsDevAutoFill form={form} />
      </TabsContent>

      <TabsContent value="spec" className="space-y-4 pt-4">
        <ModelSpecFields form={form} />
      </TabsContent>

      <TabsContent value="connection" className="space-y-4 pt-4">
        <ConnectionFields form={form} isNative={isNative} keys={keys} selectedProvider={selectedProviderKey} mode={mode} />
      </TabsContent>

      <TabsContent value="billing" className="space-y-4 pt-4">
        <BillingFields form={form} />
      </TabsContent>

      <TabsContent value="display" className="space-y-4 pt-4">
        <DisplayFields form={form} groups={groups} />
      </TabsContent>
    </Tabs>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function BasicInfoFields({ form, providers }: { form: any; providers: ProviderMeta[] }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="modelName"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>模型名称</FormLabel>
              <FormControl>
                <Input placeholder="内部模型名称，例：gpt-4o" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="correspondingModelName"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>Provider 实际模型名</FormLabel>
              <FormControl>
                <Input placeholder="Provider 接受的模型 ID" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="provider"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>Provider</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger>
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
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>模型类型</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {Object.entries(MODEL_TYPE_LABEL).map(([v, label]) => (
                    <SelectItem key={v} value={v}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ModelsDevAutoFill({ form }: { form: any }) {
  const [status, setStatus] = React.useState<"idle" | "loading" | "found" | "not_found">("idle")
  const [matchName, setMatchName] = React.useState("")
  const [result, setResult] = React.useState<ModelsDevLookupResult | null>(null)

  const handleLookup = async () => {
    const modelName = form.getValues("correspondingModelName")
    const provider = form.getValues("provider")
    if (!modelName) return

    setStatus("loading")
    try {
      const params = new URLSearchParams({ model: modelName })
      if (provider) params.set("provider", provider)
      const res = await fetch(`/api/admin/models-dev/lookup?${params}`)
      const data: ModelsDevLookupResult = await res.json()
      setResult(data)

      if (data.found && data.model) {
        applyLookupResult(form, data)
        setMatchName(`${data.model.name} (${data.model.id})`)
        setStatus("found")
      } else {
        setStatus("not_found")
      }
    } catch {
      setStatus("not_found")
    }
  }

  return (
    <div className="rounded-md border border-dashed p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm">
          <Sparkles className="h-4 w-4 text-amber-500" />
          <span className="font-medium">models.dev 自动填充</span>
          {status === "found" && (
            <Badge variant="secondary" className="text-xs">
              ✓ {matchName}
            </Badge>
          )}
          {status === "not_found" && (
            <span className="text-xs text-muted-foreground">未找到匹配，请手动填写</span>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleLookup}
          disabled={status === "loading"}
        >
          {status === "loading" ? (
            <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
          ) : (
            <Search className="mr-1 h-3.5 w-3.5" />
          )}
          查询并填充
        </Button>
      </div>
      {result && result.matches.length > 1 && (
        <div className="mt-2">
          <Select
            onValueChange={(id) => {
              const match = result.matches.find((m) => m.id === id)
              if (match) {
                form.setValue("correspondingModelName", match.id)
                handleLookup()
              }
            }}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder={`${result.matches.length} 个匹配结果`} />
            </SelectTrigger>
            <SelectContent>
              {result.matches.map((m) => (
                <SelectItem key={m.id} value={m.id} className="text-xs">
                  {m.name} ({m.providerName})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyLookupResult(form: any, data: ModelsDevLookupResult) {
  if (!data.model) return
  const m = data.model
  form.setValue("contextWindow", m.contextWindow)
  form.setValue("maxOutputTokens", m.maxOutputTokens)
  form.setValue("supportsReasoning", m.supportsReasoning)
  form.setValue("supportsToolCall", m.supportsToolCall)
  form.setValue("supportsStructuredOutput", m.supportsStructuredOutput)

  if (form.getValues("billingEnabled")) {
    if (m.inputCostPerMtok) form.setValue("inputCostUsdPerMtok", m.inputCostPerMtok)
    if (m.outputCostPerMtok) form.setValue("outputCostUsdPerMtok", m.outputCostPerMtok)
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ModelSpecFields({ form }: { form: any }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="contextWindow"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>上下文窗口 (tokens)</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  min={0}
                  placeholder="128000"
                  value={field.value ?? ""}
                  onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="maxOutputTokens"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>最大输出 tokens</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  min={0}
                  placeholder="16384"
                  value={field.value ?? ""}
                  onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <div className="space-y-3">
        <FormField
          control={form.control}
          name="supportsReasoning"
          render={({ field }: { field: any }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
              <FormLabel className="!mt-0">支持推理</FormLabel>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="supportsToolCall"
          render={({ field }: { field: any }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
              <FormLabel className="!mt-0">支持工具调用</FormLabel>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="supportsStructuredOutput"
          render={({ field }: { field: any }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
              <FormLabel className="!mt-0">支持结构化输出</FormLabel>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="isMultimodalTextModel"
          render={({ field }: { field: any }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
              <div>
                <FormLabel className="!mt-0">多模态文本模型</FormLabel>
                <p className="text-xs text-muted-foreground">
                  使用文本 API 但可输出图像，如 GPT-4o
                </p>
              </div>
            </FormItem>
          )}
        />
      </div>
    </>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ConnectionFields({ form, isNative, keys, selectedProvider, mode }: { form: any; isNative?: boolean; keys: KeyMeta[]; selectedProvider: string; mode: string }) {
  const watchedKeyType = form.watch("keyType")
  const filteredKeys = keys.filter((k) => !selectedProvider || k.provider === selectedProvider)

  return (
    <>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="baseUrl"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>Base URL{isNative ? "（Native Provider）" : ""}</FormLabel>
              <FormControl>
                <Input placeholder="https://api.example.com/v1/" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="series"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>系列</FormLabel>
              <FormControl>
                <Input placeholder="gpt-4o / glm-4.5" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <FormField
        control={form.control}
        name="keyType"
        render={({ field }: { field: any }) => (
          <FormItem>
            <FormLabel>密钥方式</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger>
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
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>API Key {mode === "edit" ? "（留空保持不变）" : ""}</FormLabel>
              <FormControl>
                <Input type="password" placeholder="sk-…" {...field} />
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
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>引用密钥库</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger>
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
    </>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function BillingFields({ form }: { form: any }) {
  const billingOn = form.watch("billingEnabled")
  const billingMode = form.watch("billingMode")

  return (
    <>
      <FormField
        control={form.control}
        name="billingEnabled"
        render={({ field }: { field: any }) => (
          <FormItem className="flex items-center gap-2">
            <FormControl>
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            </FormControl>
            <FormLabel className="!mt-0">启用计费</FormLabel>
          </FormItem>
        )}
      />
      {billingOn && (
        <>
          <FormField
            control={form.control}
            name="billingMode"
            render={({ field }: { field: any }) => (
              <FormItem>
                <FormLabel>计费模式</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="token">按 token</SelectItem>
                    <SelectItem value="call">按调用</SelectItem>
                    <SelectItem value="hybrid">混合</SelectItem>
                  </SelectContent>
                </Select>
              </FormItem>
            )}
          />
          <div className="grid grid-cols-3 gap-4">
            {(billingMode === "call" || billingMode === "hybrid") && (
              <FormField
                control={form.control}
                name="usdCostPerCall"
                render={({ field }: { field: any }) => (
                  <FormItem>
                    <FormLabel>每次调用 USD</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.0001" min={0} {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
            )}
            {(billingMode === "token" || billingMode === "hybrid") && (
              <>
                <FormField
                  control={form.control}
                  name="inputCostUsdPerMtok"
                  render={({ field }: { field: any }) => (
                    <FormItem>
                      <FormLabel>输入 USD/Mtok</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.0001" min={0} {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="outputCostUsdPerMtok"
                  render={({ field }: { field: any }) => (
                    <FormItem>
                      <FormLabel>输出 USD/Mtok</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.0001" min={0} {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </>
            )}
          </div>
        </>
      )}
    </>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function DisplayFields({ form, groups }: { form: any; groups?: ModelGroupRow[] }) {
  return (
    <>
      <div className="space-y-3">
        <FormField
          control={form.control}
          name="isRecommended"
          render={({ field }: { field: any }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
              <FormLabel className="!mt-0">推荐模型</FormLabel>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="speed"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>速度评级（1–5，留空表示未评级）</FormLabel>
              <Select
                value={field.value != null ? String(field.value) : "__none__"}
                onValueChange={(v) => field.onChange(v === "__none__" ? null : Number(v))}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="未评级" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="__none__">未评级</SelectItem>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {"★".repeat(n)}{"☆".repeat(5 - n)} ({n})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormItem>
          )}
        />
      </div>

      <Separator />

      {groups ? (
        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="groupId"
            render={({ field }: { field: any }) => (
              <FormItem>
                <FormLabel>所属模型组</FormLabel>
                <Select
                  value={field.value === "" ? "__none__" : field.value}
                  onValueChange={(v) => field.onChange(v === "__none__" ? "" : v)}
                >
                  <FormControl>
                    <SelectTrigger>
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
            render={({ field }: { field: any }) => (
              <FormItem>
                <FormLabel>组内权重（0–1000）</FormLabel>
                <FormControl>
                  <Input type="number" min={0} max={1000} {...field} />
                </FormControl>
              </FormItem>
            )}
          />
        </div>
      ) : null}

      <FormField
        control={form.control}
        name="icon"
        render={({ field }: { field: any }) => (
          <FormItem>
            <FormLabel>图标 URL（可选）</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="modelDescription"
        render={({ field }: { field: any }) => (
          <FormItem>
            <FormLabel>模型描述</FormLabel>
            <FormControl>
              <Textarea rows={2} {...field} />
            </FormControl>
          </FormItem>
        )}
      />
    </>
  )
}
