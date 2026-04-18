"use client"

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Switch,
  Textarea,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import {
  UpdateKeySchema,
  type UpdateKeyInput,
} from "../_schemas"
import { updateKeyAction } from "../_actions"
import type { KeyRow } from "../_types"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  keyRow: KeyRow
}

function toLocalInputValue(iso: string | null): string {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  // yyyy-MM-ddTHH:mm
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function EditKeyDialog({ open, onOpenChange, keyRow }: Props) {
  return (
    <FormDialog<UpdateKeyInput, { id: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="编辑密钥"
      description={`${keyRow.provider} · ${keyRow.keyName}`}
      schema={UpdateKeySchema}
      defaultValues={{
        keyId: keyRow.id,
        keyName: keyRow.keyName,
        description: keyRow.description,
        apiKey: "",
        isActive: keyRow.isActive,
        expiresAt: toLocalInputValue(keyRow.expiresAt),
      }}
      action={updateKeyAction}
      successToast="密钥已更新"
      submitLabel="保存"
    >
      {(form) => (
        <>
          <div className="space-y-2">
            <FormLabel>Provider</FormLabel>
            <Input value={keyRow.provider} readOnly disabled />
          </div>
          <FormField
            control={form.control}
            name="keyName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>密钥名称</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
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
                  <Textarea
                    rows={2}
                    {...field}
                    value={field.value ?? ""}
                  />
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
                <FormLabel>新 API 密钥（留空保持不变）</FormLabel>
                <FormControl>
                  <Input
                    type="password"
                    placeholder="留空保持现有密钥"
                    {...field}
                    value={field.value ?? ""}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="expiresAt"
            render={({ field }) => (
              <FormItem>
                <FormLabel>有效期（可选）</FormLabel>
                <FormControl>
                  <Input
                    type="datetime-local"
                    {...field}
                    value={field.value ?? ""}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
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
                <FormLabel className="!mt-0">启用此密钥</FormLabel>
                <FormMessage />
              </FormItem>
            )}
          />
        </>
      )}
    </FormDialog>
  )
}
