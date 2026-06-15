"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Checkbox,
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
import { BUNDLES, SCOPES, type Scope } from "@playkit/auth/scopes"
import { Check, ChevronDown, ChevronRight, Copy, KeyRound, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { createTokenAction } from "../_actions"
import { CreateTokenSchema, type CreateTokenInput } from "../_schemas"

/**
 * Token-creatable canonical scopes, grouped by resource. Mirrors the catalog
 * in @playkit/auth/scopes but deliberately omits workspace-level scopes
 * (`game:transfer`, `wallet:*`, `org:manage`) and `token:revoke_own` (which
 * is a role-only derivative, not user-pickable on a token). Anything in
 * `BUNDLES["developer:full"]` is a safe upper bound — see scopes.ts for
 * the contract.
 */
const PICKABLE_SCOPE_GROUPS: ReadonlyArray<{
  groupKey: string
  scopes: ReadonlyArray<Scope>
}> = [
  {
    groupKey: "game",
    scopes: [SCOPES.GAME_READ, SCOPES.GAME_EDIT, SCOPES.GAME_DELETE],
  },
  {
    groupKey: "members",
    scopes: [SCOPES.MEMBERS_READ, SCOPES.MEMBERS_MANAGE],
  },
  {
    groupKey: "token",
    scopes: [SCOPES.TOKEN_READ, SCOPES.TOKEN_CREATE, SCOPES.TOKEN_REVOKE],
  },
  {
    groupKey: "observe",
    scopes: [
      SCOPES.LOGS_READ,
      SCOPES.SPEND_READ,
      SCOPES.ACTIVITY_READ,
      SCOPES.USAGE_READ,
      SCOPES.IAP_READ,
    ],
  },
  {
    groupKey: "runtime",
    scopes: [SCOPES.AI_CALL, SCOPES.MICROBACKEND_INVOKE],
  },
]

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
      scopes: undefined,
    },
  })

  const [advancedOpen, setAdvancedOpen] = React.useState(false)
  // Canonical scope set the user has chosen in Advanced. When undefined the
  // action defaults to ["developer:full"] (the SDK init bundle). The Simple
  // section keeps that contract; Advanced lets you swap to a custom array.
  const customScopes: string[] | undefined = form.watch("scopes")
  // undefined = use the default developer:full bundle. An explicit (possibly
  // empty) array means the user customised — [] stays a real "0 scopes", never
  // silently the full bundle.
  const usingDefaultBundle = customScopes === undefined

  // Quick-pick presets that write the form's scope array. "Full" = the default
  // developer:full bundle; "Analytics" = a read-only key (usage/iap/game read);
  // "Play" = the client-distributable player:play bundle; "Custom" opens the
  // atom picker.
  const ANALYTICS_SCOPES = BUNDLES["analytics:read"] as readonly string[]
  const isAnalyticsPreset =
    !!customScopes &&
    customScopes.length === ANALYTICS_SCOPES.length &&
    ANALYTICS_SCOPES.every((s) => customScopes.includes(s))
  // Play writes the bundle alias verbatim (["player:play"]) rather than the
  // expanded atoms, so the key reads back as a clean "Play" purpose.
  const isPlayPreset =
    !!customScopes &&
    customScopes.length === 1 &&
    customScopes[0] === "player:play"
  const activePreset: "full" | "analytics" | "play" | "custom" = advancedOpen
    ? "custom"
    : usingDefaultBundle
      ? "full"
      : isAnalyticsPreset
        ? "analytics"
        : isPlayPreset
          ? "play"
          : "custom"

  React.useEffect(() => {
    if (open) {
      form.reset({ channelId, name: "", initialBalanceUsd: 10, scopes: undefined })
      setSecret(null)
      setCopied(false)
      setAdvancedOpen(false)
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

                  <div className="space-y-2 rounded-md border p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {(["full", "analytics", "play", "custom"] as const).map((p) => (
                        <Button
                          key={p}
                          type="button"
                          size="sm"
                          variant={activePreset === p ? "default" : "outline"}
                          className="h-7 px-2.5 text-[11px]"
                          onClick={() => {
                            if (p === "custom") {
                              setAdvancedOpen(true)
                              return
                            }
                            form.setValue(
                              "scopes",
                              p === "analytics"
                                ? [...ANALYTICS_SCOPES]
                                : p === "play"
                                  ? ["player:play"]
                                  : undefined,
                              { shouldDirty: true },
                            )
                            setAdvancedOpen(false)
                          }}
                        >
                          {t(`scopes.preset.${p}`)}
                        </Button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="text-sm font-medium">
                          {t("scopes.label")}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {usingDefaultBundle
                            ? t("scopes.summaryDefault", {
                                count: BUNDLES["developer:full"].length,
                              })
                            : t("scopes.summaryCustom", {
                                count: customScopes?.length ?? 0,
                              })}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setAdvancedOpen((v) => !v)}
                        className="h-7 gap-1 px-2 text-[11px]"
                      >
                        {advancedOpen ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        {advancedOpen
                          ? t("scopes.collapse")
                          : t("scopes.customize")}
                      </Button>
                    </div>

                    {advancedOpen && (
                      <ScopePicker
                        value={customScopes ?? null}
                        onChange={(next) =>
                          form.setValue(
                            "scopes",
                            // null = reset to default bundle; [] = explicit "no
                            // scopes" kept distinct, so unchecking the last box
                            // does not snap back to the full bundle.
                            next === null ? undefined : next,
                            { shouldDirty: true },
                          )
                        }
                      />
                    )}
                  </div>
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

function ScopePicker({
  value,
  onChange,
}: {
  /** null = use default bundle. Array (possibly empty) = custom selection. */
  value: string[] | null
  onChange: (next: string[] | null) => void
}) {
  const t = useTranslations("dashboard.configure.auth.tokens.create.scopes")
  // Distinct from the form value: while the picker is open the user might
  // uncheck everything (empty array). We surface that as "0 scopes" instead of
  // silently reverting to the default bundle — they have to click "Reset to
  // default" to opt back into developer:full.
  const checked = React.useMemo<ReadonlySet<string>>(
    () =>
      new Set(
        value ?? BUNDLES["developer:full"],
      ),
    [value],
  )

  const flip = (scope: Scope) => {
    const next = new Set(checked)
    if (next.has(scope)) next.delete(scope)
    else next.add(scope)
    // We always commit as an explicit array — even when it happens to equal
    // BUNDLES["developer:full"]. That's fine: the action treats both as
    // equivalent at write time (default expands to the same atoms).
    onChange([...next])
  }

  return (
    <div className="space-y-3 pt-1">
      <div className="flex items-center justify-between">
        <Badge variant="outline" className="font-mono text-[10px]">
          {checked.size} / {PICKABLE_SCOPE_GROUPS.reduce((n, g) => n + g.scopes.length, 0)}
        </Badge>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 px-2 text-[11px] text-muted-foreground"
          onClick={() => onChange(null)}
        >
          {t("resetToDefault")}
        </Button>
      </div>

      {PICKABLE_SCOPE_GROUPS.map((group) => (
        <div key={group.groupKey} className="space-y-1.5">
          <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {t(`group.${group.groupKey}`)}
          </div>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {group.scopes.map((scope) => {
              const id = `scope-${scope.replace(/:/g, "-")}`
              return (
                <label
                  key={scope}
                  htmlFor={id}
                  className="flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 hover:bg-muted/50"
                >
                  <Checkbox
                    id={id}
                    checked={checked.has(scope)}
                    onCheckedChange={() => flip(scope)}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-[11px] leading-tight">{scope}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {t(`item.${scope.replace(/:/g, ".")}`)}
                    </div>
                  </div>
                </label>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
