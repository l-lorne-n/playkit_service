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
  UpdateClientSchema,
  type UpdateClientInput,
} from "../_schemas"
import { updateRegisteredClientAction } from "../_actions"
import type { RegisteredClientRow } from "../_types"

const AVAILABLE_SCOPES = [
  { value: "player:play", label: "player:play — 玩家游玩、AI 功能" },
  { value: "developer:full", label: "developer:full — 开发者完整权限" },
] as const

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
        allowedScopes: [...client.allowedScopes],
        allowedGameIds: client.allowedGameIds?.join(", ") ?? "",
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
                      checked={Boolean(field.value)}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <FormLabel className="!mt-0">启用 Auto-Consent</FormLabel>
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
