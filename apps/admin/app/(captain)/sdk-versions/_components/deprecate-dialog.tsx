"use client"

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Textarea,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import { DeprecateSchema, type DeprecateInput } from "../_schemas"
import { deprecateSDKVersionAction } from "../_actions"
import type { SDKVersionRow } from "../_types"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  version: SDKVersionRow
}

export function DeprecateDialog({ open, onOpenChange, version }: Props) {
  return (
    <FormDialog<DeprecateInput, { id: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="废弃 SDK 版本"
      description={`${version.platform} · ${version.version}`}
      schema={DeprecateSchema}
      defaultValues={{ id: version.id, deprecationReason: "" }}
      action={deprecateSDKVersionAction}
      successToast="版本已废弃"
      submitLabel="确认废弃"
    >
      {(form) => (
        <FormField
          control={form.control}
          name="deprecationReason"
          render={({ field }) => (
            <FormItem>
              <FormLabel>废弃原因</FormLabel>
              <FormControl>
                <Textarea
                  rows={3}
                  placeholder="请填写废弃原因（支持 JSON 多语言）"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </FormDialog>
  )
}
