"use client"

import { Layers } from "lucide-react"
import {
  Badge,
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
  Textarea,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import {
  CreateDefaultModelSchema,
  type CreateDefaultModelInput,
} from "../_schemas"
import { createDefaultModelAction } from "../_actions"
import type { GroupOption } from "../_types"
import { getModelTypeLabel } from "../_types"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  groups: GroupOption[]
}

export function CreateDefaultModelDialog({
  open,
  onOpenChange,
  groups,
}: Props) {
  return (
    <FormDialog<CreateDefaultModelInput, { rerouteId: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="创建默认模型映射"
      description="设置 SDK 使用的虚拟模型名称，并绑定到一个模型组。"
      schema={CreateDefaultModelSchema}
      defaultValues={{
        virtualName: "",
        templateName: "",
        reason: "",
      }}
      action={createDefaultModelAction}
      successToast="默认模型已创建"
      submitLabel="创建"
    >
      {(form) => (
        <>
          <FormField
            control={form.control}
            name="virtualName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>SDK 虚拟名称</FormLabel>
                <FormControl>
                  <Input
                    placeholder="例如：chat-model, image-model, transcribe-model"
                    {...field}
                  />
                </FormControl>
                <p className="text-xs text-muted-foreground">
                  开发者在 SDK 中使用的模型名称，建议使用语义化命名。
                </p>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="templateName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>指向的模型组</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="选择模型组……" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {groups.map((g) => (
                      <SelectItem key={g.id} value={g.modelName}>
                        <div className="flex items-center gap-2">
                          <Badge className="bg-green-600 text-xs">
                            <Layers className="mr-1 h-3 w-3" />
                            模型组
                          </Badge>
                          <span>{g.modelName}</span>
                          <span className="text-xs text-muted-foreground">
                            {getModelTypeLabel(g.modelType)}
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  选择模型组后，路由将通过组的多 Provider 负载均衡与故障转移机制解析。
                </p>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="reason"
            render={({ field }) => (
              <FormItem>
                <FormLabel>说明（可选）</FormLabel>
                <FormControl>
                  <Textarea
                    rows={2}
                    placeholder="例如：默认文本对话模型"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </>
      )}
    </FormDialog>
  )
}
