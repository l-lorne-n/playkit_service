"use client"

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import { SetLabelSchema, type SetLabelInput } from "../_schemas"
import { setProviderLabelAction } from "../_actions"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  provider: string
  initialLabel: string
}

export function EditLabelDialog({
  open,
  onOpenChange,
  provider,
  initialLabel,
}: Props) {
  return (
    <FormDialog<SetLabelInput, { label: string }>
      open={open}
      onOpenChange={onOpenChange}
      title={`修改 ${provider} 的 label`}
      description="纯展示用途，可留空。"
      schema={SetLabelSchema}
      defaultValues={{ provider, label: initialLabel }}
      action={setProviderLabelAction}
      successToast="Label 已更新"
      submitLabel="保存"
    >
      {(form) => (
        <>
          <FormField
            control={form.control}
            name="provider"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Provider</FormLabel>
                <FormControl>
                  <Input {...field} disabled />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="label"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Label</FormLabel>
                <FormControl>
                  <Input placeholder="留空表示无 label" {...field} />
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
