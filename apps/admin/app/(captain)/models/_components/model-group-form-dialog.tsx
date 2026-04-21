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
import { X } from "lucide-react"
import {
  CreateGroupSchema,
  UpdateGroupSchema,
  type CreateGroupInput,
  type UpdateGroupInput,
} from "../_schemas"
import {
  createModelGroupAction,
  updateModelGroupAction,
} from "../_actions"
import { MODEL_TYPE_LABEL, type ModelGroupRow } from "../_types"

type CreateProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: "create"
}

type EditProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: "edit"
  initial: ModelGroupRow
}

type Props = CreateProps | EditProps

export function ModelGroupFormDialog(props: Props) {
  if (props.mode === "create") return <CreateForm {...props} />
  return <EditForm {...props} />
}

function CreateForm({ open, onOpenChange }: CreateProps) {
  return (
    <FormDialog<CreateGroupInput, { groupId: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="新建模型组"
      description="模型组是一个逻辑层，用于汇聚多个 Provider 的同类模型并提供故障转移。"
      schema={CreateGroupSchema}
      defaultValues={{
        modelName: "",
        modelType: "text",
        description: "",
        enableFailover: true,
        maxFailoverAttempts: 3,
        failoverDelayMs: 500,
        icon: "",
        supportsImageInput: false,
        maxInputImages: null,
        supportsAudioInput: false,
        maxInputAudios: null,
        sizeValidationMode: "free",
        sizeValidationMaxWidth: null,
        sizeValidationMaxHeight: null,
        sizeValidationMultiplier: null,
        sizeValidationEnum: null,
        sizeAspectRatioMap: null,
        requiresUnlock: false,
        unlockPriceUsd: null,
      }}
      action={createModelGroupAction}
      successToast="模型组已创建"
      submitLabel="创建"
      className="sm:max-w-2xl"
    >
      {(form) => <GroupFormBody form={form} mode="create" />}
    </FormDialog>
  )
}

function EditForm({ open, onOpenChange, initial }: EditProps) {
  return (
    <FormDialog<UpdateGroupInput, { groupId: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="编辑模型组"
      description={initial.modelName}
      schema={UpdateGroupSchema}
      defaultValues={{
        groupId: initial.groupId,
        modelName: initial.modelName,
        modelType: initial.modelType,
        description: initial.description ?? "",
        enableFailover: initial.enableFailover,
        maxFailoverAttempts: initial.maxFailoverAttempts,
        failoverDelayMs: initial.failoverDelayMs,
        isActive: initial.isActive,
        isVisible: initial.isVisible,
        icon: initial.icon ?? "",
        supportsImageInput: initial.supportsImageInput,
        maxInputImages: initial.maxInputImages,
        supportsAudioInput: initial.supportsAudioInput,
        maxInputAudios: initial.maxInputAudios,
        sizeValidationMode: initial.sizeValidationMode ?? "free",
        sizeValidationMaxWidth: initial.sizeValidationMaxWidth,
        sizeValidationMaxHeight: initial.sizeValidationMaxHeight,
        sizeValidationMultiplier: initial.sizeValidationMultiplier,
        sizeValidationEnum: initial.sizeValidationEnum,
        sizeAspectRatioMap: initial.sizeAspectRatioMap,
        requiresUnlock: initial.requiresUnlock,
        unlockPriceUsd: initial.unlockPriceUsd,
        fallbackTemplateId: initial.fallbackTemplateId,
      }}
      action={updateModelGroupAction}
      successToast="模型组已更新"
      submitLabel="保存"
      className="sm:max-w-2xl"
    >
      {(form) => <GroupFormBody form={form} mode="edit" initial={initial} />}
    </FormDialog>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function GroupFormBody({ form, mode, initial }: { form: any; mode: "create" | "edit"; initial?: ModelGroupRow }) {
  const modelType = form.watch("modelType")
  const showInputCaps = modelType === "text" || modelType === "image"
  const showSizeValidation = modelType === "image"
  const sizeMode = form.watch("sizeValidationMode")

  return (
    <Tabs defaultValue="basic" className="w-full">
      <TabsList className="w-full">
        <TabsTrigger value="basic" className="flex-1">基础信息</TabsTrigger>
        <TabsTrigger value="failover" className="flex-1">故障转移</TabsTrigger>
        {showInputCaps && <TabsTrigger value="input" className="flex-1">输入能力</TabsTrigger>}
        {showSizeValidation && <TabsTrigger value="size" className="flex-1">尺寸验证</TabsTrigger>}
        <TabsTrigger value="unlock" className="flex-1">解锁定价</TabsTrigger>
        {mode === "edit" && <TabsTrigger value="visibility" className="flex-1">可见性</TabsTrigger>}
      </TabsList>

      <TabsContent value="basic" className="space-y-4 pt-4">
        <FormField
          control={form.control}
          name="modelName"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>模型名称</FormLabel>
              <FormControl>
                <Input placeholder="例如：GPT-4o" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="modelType"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>类型</FormLabel>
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
        <FormField
          control={form.control}
          name="description"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>描述（可选）</FormLabel>
              <FormControl>
                <Textarea rows={2} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="icon"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>图标 URL（可选）</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </TabsContent>

      <TabsContent value="failover" className="space-y-4 pt-4">
        <FailoverFields form={form} initial={initial} />
      </TabsContent>

      {showInputCaps && (
        <TabsContent value="input" className="space-y-4 pt-4">
          <InputCapabilityFields form={form} modelType={modelType} />
        </TabsContent>
      )}

      {showSizeValidation && (
        <TabsContent value="size" className="space-y-4 pt-4">
          <SizeValidationFields form={form} sizeMode={sizeMode} />
        </TabsContent>
      )}

      <TabsContent value="unlock" className="space-y-4 pt-4">
        <UnlockFields form={form} />
      </TabsContent>

      {mode === "edit" && (
        <TabsContent value="visibility" className="space-y-4 pt-4">
          <FormField
            control={form.control}
            name="isVisible"
            render={({ field }: { field: any }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
                <FormLabel className="!mt-0">对开发者可见</FormLabel>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="isActive"
            render={({ field }: { field: any }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
                <FormLabel className="!mt-0">启用</FormLabel>
                <FormMessage />
              </FormItem>
            )}
          />
        </TabsContent>
      )}
    </Tabs>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function FailoverFields({ form, initial }: { form: any; initial?: ModelGroupRow }) {
  const enabled = form.watch("enableFailover")
  return (
    <>
      <FormField
        control={form.control}
        name="enableFailover"
        render={({ field }: { field: any }) => (
          <FormItem className="flex items-center gap-2">
            <FormControl>
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            </FormControl>
            <FormLabel className="!mt-0">启用故障转移</FormLabel>
          </FormItem>
        )}
      />
      {enabled && (
        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="maxFailoverAttempts"
            render={({ field }: { field: any }) => (
              <FormItem>
                <FormLabel>最大重试次数（1–10）</FormLabel>
                <FormControl>
                  <Input type="number" min={1} max={10} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="failoverDelayMs"
            render={({ field }: { field: any }) => (
              <FormItem>
                <FormLabel>重试延迟（毫秒 0–5000）</FormLabel>
                <FormControl>
                  <Input type="number" min={0} max={5000} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      )}
      {initial && initial.providers.length > 0 && (
        <FormField
          control={form.control}
          name="fallbackTemplateId"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>回退模板（可选）</FormLabel>
              <Select
                value={field.value ?? "__none__"}
                onValueChange={(v) => field.onChange(v === "__none__" ? null : v)}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="无回退" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="__none__">无回退</SelectItem>
                  {initial.providers.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.provider}: {p.correspondingModelName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
      {initial && initial.providers.length === 0 && (
        <p className="text-xs text-muted-foreground">
          先添加 Provider 后可配置回退模板
        </p>
      )}
    </>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function InputCapabilityFields({ form, modelType }: { form: any; modelType: string }) {
  const imgOn = form.watch("supportsImageInput")
  const audioOn = form.watch("supportsAudioInput")
  return (
    <>
      <FormField
        control={form.control}
        name="supportsImageInput"
        render={({ field }: { field: any }) => (
          <FormItem className="flex items-center gap-2">
            <FormControl>
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            </FormControl>
            <FormLabel className="!mt-0">支持图像输入</FormLabel>
          </FormItem>
        )}
      />
      {imgOn && (
        <FormField
          control={form.control}
          name="maxInputImages"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>最大输入图像数</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={field.value ?? ""}
                  onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      {modelType === "text" && (
        <>
          <FormField
            control={form.control}
            name="supportsAudioInput"
            render={({ field }: { field: any }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
                <FormLabel className="!mt-0">支持音频输入</FormLabel>
              </FormItem>
            )}
          />
          {audioOn && (
            <FormField
              control={form.control}
              name="maxInputAudios"
              render={({ field }: { field: any }) => (
                <FormItem>
                  <FormLabel>最大输入音频数</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      value={field.value ?? ""}
                      onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
        </>
      )}
    </>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function SizeValidationFields({ form, sizeMode }: { form: any; sizeMode: string }) {
  const [enumInput, setEnumInput] = React.useState("")
  const [arKey, setArKey] = React.useState("")
  const [arVal, setArVal] = React.useState("")
  const enumValues: string[] = form.watch("sizeValidationEnum") ?? []
  const arMap: Record<string, string> = form.watch("sizeAspectRatioMap") ?? {}

  return (
    <>
      <FormField
        control={form.control}
        name="sizeValidationMode"
        render={({ field }: { field: any }) => (
          <FormItem>
            <FormLabel>验证模式</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="free">无限制</SelectItem>
                <SelectItem value="max">最大尺寸</SelectItem>
                <SelectItem value="multiplier">乘数约束</SelectItem>
                <SelectItem value="enum">固定尺寸列表</SelectItem>
                <SelectItem value="aspectRatio">宽高比映射</SelectItem>
              </SelectContent>
            </Select>
          </FormItem>
        )}
      />

      {sizeMode === "max" && (
        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="sizeValidationMaxWidth"
            render={({ field }: { field: any }) => (
              <FormItem>
                <FormLabel>最大宽度</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min={1}
                    value={field.value ?? ""}
                    onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                  />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="sizeValidationMaxHeight"
            render={({ field }: { field: any }) => (
              <FormItem>
                <FormLabel>最大高度</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min={1}
                    value={field.value ?? ""}
                    onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                  />
                </FormControl>
              </FormItem>
            )}
          />
        </div>
      )}

      {sizeMode === "multiplier" && (
        <FormField
          control={form.control}
          name="sizeValidationMultiplier"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>乘数值</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  min={1}
                  value={field.value ?? ""}
                  onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                />
              </FormControl>
            </FormItem>
          )}
        />
      )}

      {sizeMode === "enum" && (
        <div className="space-y-2">
          <FormLabel>固定尺寸列表</FormLabel>
          <div className="flex items-center gap-2">
            <Input
              placeholder="1024x1024"
              value={enumInput}
              onChange={(e) => setEnumInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  if (enumInput.trim()) {
                    form.setValue("sizeValidationEnum", [...enumValues, enumInput.trim()])
                    setEnumInput("")
                  }
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (enumInput.trim()) {
                  form.setValue("sizeValidationEnum", [...enumValues, enumInput.trim()])
                  setEnumInput("")
                }
              }}
            >
              添加
            </Button>
          </div>
          <div className="flex flex-wrap gap-1">
            {enumValues.map((v, i) => (
              <Badge key={i} variant="secondary" className="gap-1">
                {v}
                <button
                  type="button"
                  onClick={() => form.setValue("sizeValidationEnum", enumValues.filter((_, j) => j !== i))}
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        </div>
      )}

      {sizeMode === "aspectRatio" && (
        <div className="space-y-2">
          <FormLabel>宽高比映射</FormLabel>
          <div className="flex items-center gap-2">
            <Input
              placeholder="尺寸 (1024x1024)"
              value={arKey}
              onChange={(e) => setArKey(e.target.value)}
              className="flex-1"
            />
            <span className="text-muted-foreground">→</span>
            <Input
              placeholder="比例 (1:1)"
              value={arVal}
              onChange={(e) => setArVal(e.target.value)}
              className="flex-1"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (arKey.trim() && arVal.trim()) {
                  form.setValue("sizeAspectRatioMap", { ...arMap, [arKey.trim()]: arVal.trim() })
                  setArKey("")
                  setArVal("")
                }
              }}
            >
              添加
            </Button>
          </div>
          <div className="space-y-1">
            {Object.entries(arMap).map(([k, v]) => (
              <div key={k} className="flex items-center gap-2 text-sm">
                <Badge variant="secondary">{k} → {v}</Badge>
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...arMap }
                    delete next[k]
                    form.setValue("sizeAspectRatioMap", Object.keys(next).length > 0 ? next : null)
                  }}
                >
                  <X className="h-3 w-3 text-muted-foreground" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function UnlockFields({ form }: { form: any }) {
  const requiresUnlock = form.watch("requiresUnlock")
  return (
    <>
      <FormField
        control={form.control}
        name="requiresUnlock"
        render={({ field }: { field: any }) => (
          <FormItem className="flex items-center gap-2">
            <FormControl>
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            </FormControl>
            <FormLabel className="!mt-0">需要解锁</FormLabel>
          </FormItem>
        )}
      />
      {requiresUnlock && (
        <FormField
          control={form.control}
          name="unlockPriceUsd"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel>解锁价格（USD）</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  value={field.value ?? ""}
                  onChange={(e) => field.onChange(e.target.value || null)}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </>
  )
}
