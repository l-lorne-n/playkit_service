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
import { SetKeyNameSchema, type SetKeyNameInput } from "../_schemas"
import { setKeyNameAction } from "../_actions"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  provider: string
  keyIndex: number
  initialName: string
}

export function RenameKeyDialog({
  open,
  onOpenChange,
  provider,
  keyIndex,
  initialName,
}: Props) {
  return (
    <FormDialog<SetKeyNameInput, { name: string }>
      open={open}
      onOpenChange={onOpenChange}
      title={`重命名 ${provider} 的 key #${keyIndex + 1}`}
      description="只是给 admin 看的名字，不会写入 Edge Config。"
      schema={SetKeyNameSchema}
      defaultValues={{ provider, keyIndex, name: initialName }}
      action={setKeyNameAction}
      successToast="名称已更新"
      submitLabel="保存"
    >
      {(form) => (
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>名称</FormLabel>
              <FormControl>
                <Input
                  placeholder="例如 primary / backup / oncall-prod-2026Q2"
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
