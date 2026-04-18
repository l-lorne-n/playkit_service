"use client"

import * as React from "react"
import {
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
  Textarea,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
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

function CreateForm({ open, onOpenChange, providers, groups, keys }: CreateProps) {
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
        groupId: "",
        weight: 100,
        modelDescription: "",
        icon: "",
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
          (initial.modelType as "text" | "image" | "transcription" | "3d") ??
          "text",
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
      }}
      action={updateTemplateAction}
      successToast="平台模板已更新"
      submitLabel="保存"
      className="sm:max-w-3xl"
    >
      {(form) => (
        <TemplateFormBody
          form={form}
          providers={providers}
          groups={groups}
          keys={keys}
          mode="edit"
        />
      )}
    </FormDialog>
  )
}

type FormBodyProps = {
  // Using `any` here because react-hook-form typing for polymorphic forms is noisy;
  // fields accessed by name are validated by the shared Zod schema at runtime.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  form: any
  providers: ProviderMeta[]
  groups?: ModelGroupRow[]
  keys?: KeyMeta[]
  mode: "create" | "edit"
}

function TemplateFormBody({ form, providers, groups, keys = [], mode }: FormBodyProps) {
  const selectedProviderKey = form.watch("provider")
  const billingOn = form.watch("billingEnabled")
  const billingMode = form.watch("billingMode")
  const watchedKeyType = form.watch("keyType")
  const filteredKeys = keys.filter((k) => !selectedProviderKey || k.provider === selectedProviderKey)

  const isNative = providers.find((p: ProviderMeta) => p.key === selectedProviderKey)?.native

  React.useEffect(() => {
    const p = providers.find((pr: ProviderMeta) => pr.key === selectedProviderKey)
    if (p) {
      form.setValue("baseUrl", p.baseUrl)
    }
  }, [selectedProviderKey, providers, form])

  return (
    <>
      <h4 className="text-sm font-medium text-muted-foreground">基础信息</h4>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="modelName"
          render={({ field }) => (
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
          render={({ field }) => (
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
          render={({ field }) => (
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
          render={({ field }) => (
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
      </div>

      <Separator />
      <h4 className="text-sm font-medium text-muted-foreground">连接与密钥</h4>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="baseUrl"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Base URL{isNative ? "（Native Provider，通常无需修改）" : ""}</FormLabel>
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
          render={({ field }) => (
            <FormItem>
              <FormLabel>系列</FormLabel>
              <FormControl>
                <Input placeholder="gpt-4o / glm-4.5 / claude-3-5-sonnet" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <FormField
        control={form.control}
        name="keyType"
        render={({ field }) => (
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
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                API Key {mode === "edit" ? "（留空保持不变）" : ""}
              </FormLabel>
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
          render={({ field }) => (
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

      <Separator />
      <h4 className="text-sm font-medium text-muted-foreground">计费配置</h4>
      <FormField
        control={form.control}
        name="billingEnabled"
        render={({ field }) => (
          <FormItem className="flex items-center gap-2">
            <FormControl>
              <Switch
                checked={field.value}
                onCheckedChange={field.onChange}
              />
            </FormControl>
            <FormLabel className="!mt-0">启用计费</FormLabel>
            <FormMessage />
          </FormItem>
        )}
      />

      {billingOn && (
        <>
          <FormField
            control={form.control}
            name="billingMode"
            render={({ field }) => (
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
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-3 gap-4">
            {(billingMode === "call" || billingMode === "hybrid") && (
              <FormField
                control={form.control}
                name="usdCostPerCall"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>每次调用 USD</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.0001" min={0} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {(billingMode === "token" || billingMode === "hybrid") && (
              <>
                <FormField
                  control={form.control}
                  name="inputCostUsdPerMtok"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>输入 USD/Mtok</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.0001" min={0} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="outputCostUsdPerMtok"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>输出 USD/Mtok</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.0001" min={0} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}
          </div>
        </>
      )}

      <Separator />
      <h4 className="text-sm font-medium text-muted-foreground">分组与描述</h4>
      {groups ? (
        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="groupId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{mode === "create" ? "加入模型组（可选）" : "所属模型组"}</FormLabel>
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
                    <SelectItem value="__none__">不加入模型组（独立模板）</SelectItem>
                    {groups.map((g) => (
                      <SelectItem key={g.groupId} value={g.groupId}>
                        {g.modelName}（{g.modelType}）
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
            name="weight"
            render={({ field }) => (
              <FormItem>
                <FormLabel>组内权重（0–100）</FormLabel>
                <FormControl>
                  <Input type="number" min={0} max={100} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      ) : null}

      <FormField
        control={form.control}
        name="icon"
        render={({ field }) => (
          <FormItem>
            <FormLabel>图标 URL（可选）</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="modelDescription"
        render={({ field }) => (
          <FormItem>
            <FormLabel>模型描述</FormLabel>
            <FormControl>
              <Textarea rows={2} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  )
}
