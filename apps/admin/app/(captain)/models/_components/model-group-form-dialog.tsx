"use client"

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
  Switch,
  Textarea,
} from "@playkit/ui"
import { FormDialog } from "@/components/primitives"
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
      }}
      action={createModelGroupAction}
      successToast="模型组已创建"
      submitLabel="创建"
    >
      {(form) => (
        <>
          <FormField
            control={form.control}
            name="modelName"
            render={({ field }) => (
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
            render={({ field }) => (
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
            name="description"
            render={({ field }) => (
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
            render={({ field }) => (
              <FormItem>
                <FormLabel>图标（URL，可选）</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="maxFailoverAttempts"
              render={({ field }) => (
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
              render={({ field }) => (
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
          <FormField
            control={form.control}
            name="enableFailover"
            render={({ field }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                </FormControl>
                <FormLabel className="!mt-0">启用故障转移</FormLabel>
                <FormMessage />
              </FormItem>
            )}
          />
        </>
      )}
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
      }}
      action={updateModelGroupAction}
      successToast="模型组已更新"
      submitLabel="保存"
    >
      {(form) => (
        <>
          <FormField
            control={form.control}
            name="modelName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>模型名称</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="modelType"
            render={({ field }) => (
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
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>描述</FormLabel>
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
            render={({ field }) => (
              <FormItem>
                <FormLabel>图标 URL</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="maxFailoverAttempts"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>最大重试次数</FormLabel>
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
              render={({ field }) => (
                <FormItem>
                  <FormLabel>重试延迟（毫秒）</FormLabel>
                  <FormControl>
                    <Input type="number" min={0} max={5000} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="enableFailover"
            render={({ field }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                </FormControl>
                <FormLabel className="!mt-0">启用故障转移</FormLabel>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2">
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <FormLabel className="!mt-0">启用</FormLabel>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="isVisible"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2">
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <FormLabel className="!mt-0">对开发者可见</FormLabel>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </>
      )}
    </FormDialog>
  )
}
