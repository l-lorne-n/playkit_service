"use client"

import {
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
  CreateKeySchema,
  type CreateKeyInput,
} from "../_schemas"
import { createKeyAction } from "../_actions"
import type { ProviderOption } from "../_types"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  providerOptions: ProviderOption[]
}

export function CreateKeyDialog({ open, onOpenChange, providerOptions }: Props) {
  return (
    <FormDialog<CreateKeyInput, { id: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="添加密钥"
      description="为指定 Provider 添加新的 API 密钥"
      schema={CreateKeySchema}
      defaultValues={{
        provider: "",
        keyName: "",
        description: "",
        apiKey: "",
        expiresAt: "",
      }}
      action={createKeyAction}
      successToast="密钥创建成功"
      submitLabel="创建"
    >
      {(form) => (
        <>
          <FormField
            control={form.control}
            name="provider"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Provider</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="选择 Provider" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {providerOptions.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="keyName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>密钥名称</FormLabel>
                <FormControl>
                  <Input placeholder="例如：primary, backup, test" {...field} />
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
                    placeholder="密钥用途描述……"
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
                <FormLabel>API 密钥</FormLabel>
                <FormControl>
                  <Input type="password" placeholder="输入 API 密钥" {...field} />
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
                <p className="text-xs text-muted-foreground">
                  留空表示永不过期，到期前 15 天会显示提醒。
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
