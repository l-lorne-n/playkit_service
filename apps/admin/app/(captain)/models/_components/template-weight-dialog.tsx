"use client"

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from "@playkit/ui"
import { FormDialog } from "@/components/primitives"
import {
  UpdateTemplateWeightSchema,
  type UpdateTemplateWeightInput,
} from "../_schemas"
import { updateTemplateWeightAction } from "../_actions"
import type { TemplateRow } from "../_types"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  template: TemplateRow
}

export function TemplateWeightDialog({ open, onOpenChange, template }: Props) {
  return (
    <FormDialog<UpdateTemplateWeightInput, { templateId: string; weight: number }>
      open={open}
      onOpenChange={onOpenChange}
      title="调整模板权重"
      description={`${template.modelName} · ${template.provider}`}
      schema={UpdateTemplateWeightSchema}
      defaultValues={{
        templateId: template.id,
        weight: template.weight,
      }}
      action={updateTemplateWeightAction}
      successToast="权重已更新"
      submitLabel="保存"
    >
      {(form) => (
        <FormField
          control={form.control}
          name="weight"
          render={({ field }) => (
            <FormItem>
              <FormLabel>权重（0–100）</FormLabel>
              <FormControl>
                <Input type="number" min={0} max={100} {...field} />
              </FormControl>
              <p className="text-xs text-muted-foreground">
                权重越高，选中该 Provider 的概率越大。
              </p>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </FormDialog>
  )
}
