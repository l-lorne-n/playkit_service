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
import { FormDialog } from "@/components/primitives"
import {
  UpdateClientSchema,
  type UpdateClientInput,
} from "../_schemas"
import { updateRegisteredClientAction } from "../_actions"
import type { RegisteredClientRow } from "../_types"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  client: RegisteredClientRow
}

export function EditClientDialog({ open, onOpenChange, client }: Props) {
  return (
    <FormDialog<UpdateClientInput, { id: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="编辑客户端"
      description={`${client.clientId} · ${client.clientName}`}
      schema={UpdateClientSchema}
      defaultValues={{
        id: client.id,
        clientName: client.clientName,
        autoConsent: client.autoConsent,
        allowedScopes: client.allowedScopes.join(", "),
        notes: client.notes ?? "",
        isActive: client.isActive,
      }}
      action={updateRegisteredClientAction}
      successToast="客户端已更新"
      submitLabel="保存"
    >
      {(form) => (
        <>
          <FormField
            control={form.control}
            name="clientName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>显示名称</FormLabel>
                <FormControl>
                  <Input {...field} value={field.value ?? ""} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="allowedScopes"
            render={({ field }) => (
              <FormItem>
                <FormLabel>允许的 Scopes（英文逗号分隔）</FormLabel>
                <FormControl>
                  <Input {...field} value={field.value ?? ""} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="autoConsent"
            render={({ field }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Switch
                    checked={Boolean(field.value)}
                    onCheckedChange={field.onChange}
                  />
                </FormControl>
                <FormLabel className="!mt-0">启用 Auto-Consent</FormLabel>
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
                    checked={Boolean(field.value)}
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
            name="notes"
            render={({ field }) => (
              <FormItem>
                <FormLabel>备注</FormLabel>
                <FormControl>
                  <Textarea rows={2} {...field} value={field.value ?? ""} />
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
