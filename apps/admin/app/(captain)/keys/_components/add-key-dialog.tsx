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
import { AddKeySchema, type AddKeyInput } from "../_schemas"
import { addKeyAction } from "../_actions"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  provider: string
}

export function AddKeyDialog({ open, onOpenChange, provider }: Props) {
  return (
    <FormDialog<AddKeyInput, { keyIndex: number }>
      open={open}
      onOpenChange={onOpenChange}
      title={`添加 key 到 ${provider}`}
      description="key 明文会被加密后追加到 pool。全球生效需 ≤10 秒。"
      schema={AddKeySchema}
      defaultValues={{ provider, keyName: "", apiKey: "" }}
      action={addKeyAction}
      successToast="Key 已添加"
      submitLabel="添加"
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
            name="keyName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>名称（可选）</FormLabel>
                <FormControl>
                  <Input placeholder="例如：backup" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="apiKey"
            render={({ field }) => (
              <FormItem>
                <FormLabel>API key（明文）</FormLabel>
                <FormControl>
                  <Input type="password" placeholder="sk-..." {...field} />
                </FormControl>
                <p className="text-xs text-muted-foreground">
                  保存后立即加密。明文不会再展示。
                </p>
                <FormMessage />
              </FormItem>
            )}
          />
        </>
      )}
    </FormDialog>
  )
}
