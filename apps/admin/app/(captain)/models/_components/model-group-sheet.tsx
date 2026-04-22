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
import { X } from "lucide-react"
import { FormSheet } from "./form-sheet"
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

export function ModelGroupSheet(props: Props) {
  if (props.mode === "create") return <CreateForm {...props} />
  return <EditForm {...props} />
}

function CreateForm({ open, onOpenChange }: CreateProps) {
  return (
    <FormSheet<CreateGroupInput, { groupId: string }>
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
    >
      {(form) => <GroupFormBody form={form} mode="create" />}
    </FormSheet>
  )
}

function EditForm({ open, onOpenChange, initial }: EditProps) {
  return (
    <FormSheet<UpdateGroupInput, { groupId: string }>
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
    >
      {(form) => <GroupFormBody form={form} mode="edit" initial={initial} />}
    </FormSheet>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function GroupFormBody({ form, mode, initial }: { form: any; mode: "create" | "edit"; initial?: ModelGroupRow }) {
  const modelType = form.watch("modelType")
  const showInputCaps = modelType === "text" || modelType === "image"
  const showSizeValidation = modelType === "image"
  const sizeMode = form.watch("sizeValidationMode")

  return (
    <div className="space-y-5">
      {/* 基础信息 */}
      <section>
        <h3 className="text-sm font-semibold">基础信息</h3>
        <Separator className="my-3" />
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <FormField
            control={form.control}
            name="modelName"
            render={({ field }: { field: any }) => (
              <FormItem>
                <FormLabel className="text-xs font-medium text-muted-foreground">模型名称</FormLabel>
                <FormControl>
                  <Input className="h-8 text-sm" placeholder="例如：GPT-4o" {...field} />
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
                <FormLabel className="text-xs font-medium text-muted-foreground">类型</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="h-8 text-sm">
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
          <div className="col-span-2">
            <Controller
              name="description"
              control={form.control}
              render={({ field }) => (
                <I18nInput
                  label="描述（可选）"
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
          <div className="col-span-2">
            <FormField
              control={form.control}
              name="icon"
              render={({ field }: { field: any }) => (
                <FormItem>
                  <FormLabel className="text-xs font-medium text-muted-foreground">图标 URL（可选）</FormLabel>
                  <FormControl>
                    <Input className="h-8 text-sm" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>
      </section>

      {/* 故障转移 */}
      <section>
        <h3 className="text-sm font-semibold">故障转移</h3>
        <Separator className="my-3" />
        <FailoverFields form={form} initial={initial} />
      </section>

      {/* 输入能力 */}
      {showInputCaps && (
        <section>
          <h3 className="text-sm font-semibold">输入能力</h3>
          <Separator className="my-3" />
          <InputCapabilityFields form={form} modelType={modelType} />
        </section>
      )}

      {/* 尺寸验证 */}
      {showSizeValidation && (
        <section>
          <h3 className="text-sm font-semibold">尺寸验证</h3>
          <Separator className="my-3" />
          <SizeValidationFields form={form} sizeMode={sizeMode} />
        </section>
      )}

      {/* 解锁定价 */}
      <section>
        <h3 className="text-sm font-semibold">解锁定价</h3>
        <Separator className="my-3" />
        <UnlockFields form={form} />
      </section>

      {/* 可见性（编辑模式） */}
      {mode === "edit" && (
        <section>
          <h3 className="text-sm font-semibold">可见性</h3>
          <Separator className="my-3" />
          <div className="space-y-2">
            <FormField
              control={form.control}
              name="isVisible"
              render={({ field }: { field: any }) => (
                <FormItem className="flex items-center gap-2">
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <FormLabel className="!mt-0 text-xs font-medium text-muted-foreground">对开发者可见</FormLabel>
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
                  <FormLabel className="!mt-0 text-xs font-medium text-muted-foreground">启用</FormLabel>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </section>
      )}
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function FailoverFields({ form, initial }: { form: any; initial?: ModelGroupRow }) {
  const enabled = form.watch("enableFailover")
  return (
    <div className="space-y-3">
      <FormField
        control={form.control}
        name="enableFailover"
        render={({ field }: { field: any }) => (
          <FormItem className="flex items-center gap-2">
            <FormControl>
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            </FormControl>
            <FormLabel className="!mt-0 text-xs font-medium text-muted-foreground">启用故障转移</FormLabel>
          </FormItem>
        )}
      />
      {enabled && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <FormField
            control={form.control}
            name="maxFailoverAttempts"
            render={({ field }: { field: any }) => (
              <FormItem>
                <FormLabel className="text-xs font-medium text-muted-foreground">最大重试次数（1–10）</FormLabel>
                <FormControl>
                  <Input className="h-8 text-sm" type="number" min={1} max={10} {...field} />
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
                <FormLabel className="text-xs font-medium text-muted-foreground">重试延迟（毫秒 0–5000）</FormLabel>
                <FormControl>
                  <Input className="h-8 text-sm" type="number" min={0} max={5000} {...field} />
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
              <FormLabel className="text-xs font-medium text-muted-foreground">回退模板（可选）</FormLabel>
              <Select
                value={field.value ?? "__none__"}
                onValueChange={(v) => field.onChange(v === "__none__" ? null : v)}
              >
                <FormControl>
                  <SelectTrigger className="h-8 text-sm">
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
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function InputCapabilityFields({ form, modelType }: { form: any; modelType: string }) {
  const imgOn = form.watch("supportsImageInput")
  const audioOn = form.watch("supportsAudioInput")
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 items-end">
        <FormField
          control={form.control}
          name="supportsImageInput"
          render={({ field }: { field: any }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
              <FormLabel className="!mt-0 text-xs font-medium text-muted-foreground">支持图像输入</FormLabel>
            </FormItem>
          )}
        />
        {imgOn && (
          <FormField
            control={form.control}
            name="maxInputImages"
            render={({ field }: { field: any }) => (
              <FormItem>
                <FormLabel className="text-xs font-medium text-muted-foreground">最大输入图像数</FormLabel>
                <FormControl>
                  <Input
                    className="h-8 text-sm"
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
      </div>

      {modelType === "text" && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 items-end">
          <FormField
            control={form.control}
            name="supportsAudioInput"
            render={({ field }: { field: any }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
                <FormLabel className="!mt-0 text-xs font-medium text-muted-foreground">支持音频输入</FormLabel>
              </FormItem>
            )}
          />
          {audioOn && (
            <FormField
              control={form.control}
              name="maxInputAudios"
              render={({ field }: { field: any }) => (
                <FormItem>
                  <FormLabel className="text-xs font-medium text-muted-foreground">最大输入音频数</FormLabel>
                  <FormControl>
                    <Input
                      className="h-8 text-sm"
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
        </div>
      )}
    </div>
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
    <div className="space-y-3">
      <FormField
        control={form.control}
        name="sizeValidationMode"
        render={({ field }: { field: any }) => (
          <FormItem>
            <FormLabel className="text-xs font-medium text-muted-foreground">验证模式</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger className="h-8 text-sm">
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
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <FormField
            control={form.control}
            name="sizeValidationMaxWidth"
            render={({ field }: { field: any }) => (
              <FormItem>
                <FormLabel className="text-xs font-medium text-muted-foreground">最大宽度</FormLabel>
                <FormControl>
                  <Input
                    className="h-8 text-sm"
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
                <FormLabel className="text-xs font-medium text-muted-foreground">最大高度</FormLabel>
                <FormControl>
                  <Input
                    className="h-8 text-sm"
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
              <FormLabel className="text-xs font-medium text-muted-foreground">乘数值</FormLabel>
              <FormControl>
                <Input
                  className="h-8 text-sm"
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
          <FormLabel className="text-xs font-medium text-muted-foreground">固定尺寸列表</FormLabel>
          <div className="flex items-center gap-2">
            <Input
              className="h-8 text-sm"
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
          <FormLabel className="text-xs font-medium text-muted-foreground">宽高比映射</FormLabel>
          <div className="flex items-center gap-2">
            <Input
              className="h-8 text-sm flex-1"
              placeholder="尺寸 (1024x1024)"
              value={arKey}
              onChange={(e) => setArKey(e.target.value)}
            />
            <span className="text-muted-foreground">→</span>
            <Input
              className="h-8 text-sm flex-1"
              placeholder="比例 (1:1)"
              value={arVal}
              onChange={(e) => setArVal(e.target.value)}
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
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function UnlockFields({ form }: { form: any }) {
  const requiresUnlock = form.watch("requiresUnlock")
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-3 items-end">
      <FormField
        control={form.control}
        name="requiresUnlock"
        render={({ field }: { field: any }) => (
          <FormItem className="flex items-center gap-2">
            <FormControl>
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            </FormControl>
            <FormLabel className="!mt-0 text-xs font-medium text-muted-foreground">需要解锁</FormLabel>
          </FormItem>
        )}
      />
      {requiresUnlock && (
        <FormField
          control={form.control}
          name="unlockPriceUsd"
          render={({ field }: { field: any }) => (
            <FormItem>
              <FormLabel className="text-xs font-medium text-muted-foreground">解锁价格（USD）</FormLabel>
              <FormControl>
                <Input
                  className="h-8 text-sm"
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
    </div>
  )
}
