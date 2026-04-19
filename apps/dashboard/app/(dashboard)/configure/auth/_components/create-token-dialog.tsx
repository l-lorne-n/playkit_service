"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  InlineSpinner,
  Input,
} from "@playkit/ui"
import { useAction } from "@playkit/console/hooks"
import { Check, Copy, KeyRound, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { createTokenAction } from "../_actions"
import { CreateTokenSchema, type CreateTokenInput } from "../_schemas"

/**
 * 创建 token：表单 → 调 action → 一次性展示明文 → 确认后清空并关闭。
 *
 * 关键：token id (`dev-<uuid>`) 本身就是密钥，之后只会以截断形式出现。
 * 所以"一次性明文展示"这一步在 UX 上必须做显眼。
 */
export function CreateTokenDialog({
  channelId,
  open,
  onOpenChange,
}: {
  channelId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("dashboard.configure.auth.tokens.create")
  const [secret, setSecret] = React.useState<{
    id: string
    name: string | null
  } | null>(null)
  const [copied, setCopied] = React.useState(false)

  const form = useForm<CreateTokenInput>({
    resolver: zodResolver(CreateTokenSchema) as never,
    defaultValues: {
      channelId,
      name: "",
      initialBalanceUsd: 10,
    },
  })

  React.useEffect(() => {
    if (open) {
      form.reset({ channelId, name: "", initialBalanceUsd: 10 })
      setSecret(null)
      setCopied(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, channelId])

  const { run, isPending } = useAction(createTokenAction, {
    errorToast: true,
    onSuccess: (data) => {
      setSecret(data)
    },
  })

  const onSubmit = form.handleSubmit(async (values) => {
    const r = await run(values)
    if (!r.ok && r.fieldErrors) {
      for (const [k, msgs] of Object.entries(r.fieldErrors)) {
        form.setError(k as never, { message: msgs.join("; ") })
      }
    }
  })

  const handleCopy = async () => {
    if (!secret) return
    try {
      await navigator.clipboard.writeText(secret.id)
      setCopied(true)
      toast.success(t("copied"))
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error(t("copyFailed"))
    }
  }

  const canCloseNow = !isPending

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (canCloseNow) onOpenChange(next)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>

        {/* Step 2: 已生成 —— 一次性展示明文 */}
        {secret ? (
          <>
            <DialogBody>
              <div className="space-y-4">
                <Alert>
                  <TriangleAlert className="h-4 w-4" />
                  <AlertDescription>{t("saveNowNotice")}</AlertDescription>
                </Alert>

                <div className="space-y-1">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">
                    {t("tokenValue")}
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 break-all rounded border bg-muted px-2 py-1.5 font-mono text-xs">
                      {secret.id}
                    </code>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      onClick={handleCopy}
                      aria-label={t("copy")}
                    >
                      {copied ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>

                <div className="text-xs text-muted-foreground">
                  {secret.name ? (
                    <span>
                      {t("nameLabel")}: <strong>{secret.name}</strong>
                    </span>
                  ) : null}
                </div>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                onClick={() => {
                  setSecret(null)
                  onOpenChange(false)
                }}
              >
                {t("done")}
              </Button>
            </DialogFooter>
          </>
        ) : (
          // Step 1: 未生成 —— 收集名字 + 预算
          <Form {...(form as unknown as React.ComponentProps<typeof Form>)}>
            <form
              onSubmit={onSubmit}
              className="flex min-h-0 flex-1 flex-col gap-4"
            >
              <DialogBody>
                <div className="space-y-4">
                  <FormField
                    control={form.control as never}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="flex items-center gap-1">
                          <KeyRound className="h-3.5 w-3.5" />
                          {t("nameLabel")}
                        </FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder={t("namePlaceholder")}
                            maxLength={50}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control as never}
                    name="initialBalanceUsd"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("budgetLabel")}</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={0.01}
                            step={0.01}
                            {...field}
                            value={field.value ?? ""}
                            onChange={(e) =>
                              field.onChange(e.target.valueAsNumber)
                            }
                          />
                        </FormControl>
                        <FormDescription>{t("budgetHelp")}</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </DialogBody>
              <DialogFooter className="gap-2 sm:gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => onOpenChange(false)}
                >
                  {t("cancel")}
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? (
                    <InlineSpinner size="sm" className="mr-2" />
                  ) : null}
                  {t("create")}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  )
}
