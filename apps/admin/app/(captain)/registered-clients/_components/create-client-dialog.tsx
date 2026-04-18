"use client"

import {
  Checkbox,
  FormControl,
  FormDescription,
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
  CreateClientSchema,
  type CreateClientInput,
} from "../_schemas"
import { createRegisteredClientAction } from "../_actions"

const AVAILABLE_SCOPES = [
  { value: "player:play", label: "player:play — 玩家游玩、AI 功能" },
  { value: "developer:full", label: "developer:full — 开发者完整权限" },
] as const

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
        allowedScopes: ["player:play"],
        allowedGameIds: "",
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
            render={({ field }) => {
              const current: string[] = Array.isArray(field.value)
                ? field.value
                : []
              const selected = new Set(current)
              function toggle(scope: string, checked: boolean) {
                const next = new Set(selected)
                if (checked) next.add(scope)
                else next.delete(scope)
                field.onChange(Array.from(next))
              }
              return (
                <FormItem>
                  <FormLabel>允许的 Scopes</FormLabel>
                  <div className="space-y-2">
                    {AVAILABLE_SCOPES.map((s) => (
                      <label
                        key={s.value}
                        className="flex items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={selected.has(s.value)}
                          onCheckedChange={(checked) =>
                            toggle(s.value, Boolean(checked))
                          }
                        />
                        {s.label}
                      </label>
                    ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )
            }}
          />
          <FormField
            control={form.control}
            name="allowedGameIds"
            render={({ field }) => (
              <FormItem>
                <FormLabel>限定 Game IDs（可选）</FormLabel>
                <FormControl>
                  <Input
                    placeholder="留空表示不限制，多个用英文逗号分隔"
                    {...field}
                    value={field.value ?? ""}
                  />
                </FormControl>
                <FormDescription>
                  填写后该客户端只能访问指定的游戏，留空则不限制。
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="autoConsent"
            render={({ field }) => (
              <FormItem className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <FormLabel className="!mt-0">
                    启用 Auto-Consent（跳过用户确认）
                  </FormLabel>
                </div>
                <FormDescription>
                  仅限内部可信客户端使用。启用后用户登录时将跳过 OAuth 授权确认页。
                </FormDescription>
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
