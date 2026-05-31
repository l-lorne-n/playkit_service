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
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import {
  CreateProviderSchema,
  type CreateProviderInput,
} from "../_schemas"
import { createProviderAction } from "../_actions"
import type { ProviderOption } from "../_types"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  providerOptions: ProviderOption[]
}

export function CreateProviderDialog({
  open,
  onOpenChange,
  providerOptions,
}: Props) {
  return (
    <FormDialog<CreateProviderInput, { provider: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="添加 Provider"
      description={
        "在 Edge Config 中创建一个新的 provider 条目，并加入第一把 key。" +
        " key 明文会先用 ENCRYPTION_KEY 加密再写入。"
      }
      schema={CreateProviderSchema}
      defaultValues={{ provider: "", label: "", keyName: "", apiKey: "" }}
      action={createProviderAction}
      successToast="Provider 创建成功（全球生效需 ≤10 秒）"
      submitLabel="创建"
    >
      {(form) => (
        <>
          <FormField
            control={form.control}
            name="provider"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Provider id</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="选择或自定义 provider" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {providerOptions.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label} ({o.value})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormControl>
                  <Input
                    placeholder="或直接输入 provider id"
                    value={field.value}
                    onChange={(e) => field.onChange(e.target.value)}
                  />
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
                <FormLabel>Label（可选）</FormLabel>
                <FormControl>
                  <Input placeholder="例如：OpenAI production" {...field} />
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
                <FormLabel>第一把 key 的名字（可选）</FormLabel>
                <FormControl>
                  <Input placeholder="例如：primary" {...field} />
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
                  保存后即被加密；Edge Config 上只能看到密文。明文不会再展示，请妥善保管。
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
