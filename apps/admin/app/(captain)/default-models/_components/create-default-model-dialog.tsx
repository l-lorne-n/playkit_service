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
import type { TemplateOption } from "../_types"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  templates: TemplateOption[]
}

export function CreateDefaultModelDialog({
  open,
  onOpenChange,
  templates,
}: Props) {
  return (
    <FormDialog<CreateDefaultModelInput, { rerouteId: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="创建默认模型映射"
      description="设置 SDK 使用的虚拟模型名称，并绑定到一个现有模板。"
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
                <FormLabel>指向的模型</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="选择模型……" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={t.modelName}>
                        <div className="flex items-center gap-2">
                          <span>{t.modelName}（{t.provider}）</span>
                          {t.hasGroup ? (
                            <Badge className="bg-green-600 text-xs">
                              <Layers className="mr-1 h-3 w-3" />
                              模型组
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs">
                              {t.provider}
                            </Badge>
                          )}
                          <span className="text-xs text-muted-foreground">
                            → {t.correspondingModelName}
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  带有「模型组」标记的模型支持多 Provider 故障转移。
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
