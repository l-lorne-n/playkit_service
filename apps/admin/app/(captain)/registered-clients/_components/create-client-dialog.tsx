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
  CreateClientSchema,
  type CreateClientInput,
} from "../_schemas"
import { createRegisteredClientAction } from "../_actions"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSecretRevealed: (secret: string) => void
}

export function CreateClientDialog({
  open,
  onOpenChange,
  onSecretRevealed,
}: Props) {
  return (
    <FormDialog<CreateClientInput, { id: string; clientId: string; clientSecret: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="注册新客户端"
      description="创建一个新的 OAuth 客户端，创建成功后会显示一次性的 Client Secret。"
      schema={CreateClientSchema}
      defaultValues={{
        clientId: "",
        clientName: "",
        autoConsent: false,
        allowedScopes: "player:play",
        notes: "",
      }}
      action={createRegisteredClientAction}
      onSuccess={(data) => onSecretRevealed(data.clientSecret)}
      successToast="客户端已创建"
      submitLabel="创建"
    >
      {(form) => (
        <>
          <FormField
            control={form.control}
            name="clientId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Client ID</FormLabel>
                <FormControl>
                  <Input placeholder="例如：agentland-space" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="clientName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>显示名称</FormLabel>
                <FormControl>
                  <Input placeholder="例如：Agentland Space" {...field} />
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
                  <Input placeholder="player:play, developer:full" {...field} />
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
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                </FormControl>
                <FormLabel className="!mt-0">
                  启用 Auto-Consent（跳过用户确认）
                </FormLabel>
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
                  <Textarea rows={2} placeholder="可选" {...field} />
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
