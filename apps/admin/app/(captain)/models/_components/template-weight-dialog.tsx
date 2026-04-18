"use client"

import * as React from "react"
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import {
  UpdateTemplateWeightSchema,
  type UpdateTemplateWeightInput,
} from "../_schemas"
import { updateTemplateWeightAction } from "../_actions"
import type { TemplateRow } from "../_types"

type Sibling = {
  id: string
  modelName: string
  weight: number
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  template: TemplateRow
  /** 同模型组内的其他模板（不含当前模板本身）。未分组时传空或省略。 */
  siblings?: Sibling[]
}

export function TemplateWeightDialog({
  open,
  onOpenChange,
  template,
  siblings,
}: Props) {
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
      {(form) => {
        const rawWeight = form.watch("weight")
        const currentWeight =
          typeof rawWeight === "number"
            ? rawWeight
            : Number(rawWeight) || 0
        const hasSiblings = Array.isArray(siblings) && siblings.length > 0

        // 计算占比：仅当属于模型组时展示。
        const rows = hasSiblings
          ? [
              {
                id: template.id,
                modelName: template.modelName,
                weight: currentWeight,
                isCurrent: true,
              },
              ...siblings!.map((s) => ({
                id: s.id,
                modelName: s.modelName,
                weight: s.weight,
                isCurrent: false,
              })),
            ]
          : []
        const totalWeight = rows.reduce((acc, r) => acc + (r.weight || 0), 0)

        return (
          <div className="space-y-4">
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

            {hasSiblings ? (
              <div className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">
                  同模型组权重对比
                </div>
                <div className="rounded-md border">
                  <ul className="divide-y text-sm">
                    {rows.map((r) => {
                      const pct =
                        totalWeight > 0
                          ? (r.weight / totalWeight) * 100
                          : 0
                      return (
                        <li
                          key={r.id}
                          className="flex items-center justify-between gap-2 px-3 py-2"
                        >
                          <span
                            className={
                              r.isCurrent
                                ? "truncate font-medium"
                                : "truncate text-muted-foreground"
                            }
                            title={r.modelName}
                          >
                            {r.modelName}
                            {r.isCurrent ? (
                              <span className="ml-1 text-xs text-primary">
                                （当前）
                              </span>
                            ) : null}
                          </span>
                          <span className="shrink-0 font-mono text-xs tabular-nums">
                            {r.weight} · {pct.toFixed(1)}%
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </div>
            ) : null}
          </div>
        )
      }}
    </FormDialog>
  )
}
