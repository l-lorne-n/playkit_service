"use client"

import * as React from "react"
import type { z } from "zod"
import { useTranslations } from "next-intl"
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  InlineSpinner,
  Input,
  Label,
  Switch,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import { useAction } from "@playkit/console/hooks"
import {
  CheckCircle2,
  ExternalLink,
  Gamepad2,
  Info,
  Pencil,
  ShieldCheck,
  XCircle,
} from "lucide-react"
import type { AuthBundle } from "../_types"
import {
  UpdateSteamConfigSchema,
  type UpdateSteamConfigInput,
} from "../_schemas"
import {
  enableSteamAuthAction,
  updateSteamConfigAction,
} from "../_actions"

/**
 * Steam 配置卡片：
 * - Steam 渠道的 channel：永远启用（Switch 只读），可编辑 App ID / API Key。
 * - 非 Steam 渠道：开关默认关，需要管理员手动开启（后端收紧了角色）。
 */
export function SteamCard({ bundle }: { bundle: AuthBundle }) {
  const t = useTranslations("dashboard.configure.auth.steam")
  const [editOpen, setEditOpen] = React.useState(false)
  const { steam } = bundle

  const { run: toggleRun, isPending: toggling } = useAction(
    enableSteamAuthAction,
    {
      errorToast: true,
      successToast: t("toggleSuccess"),
    },
  )

  // Steam 渠道下 enable_steam_auth 由系统兜底；禁用开关。
  const toggleDisabled =
    !bundle.isModifiable || toggling || steam.isSteamChannel

  const defaults: UpdateSteamConfigInput = {
    channelId: bundle.channelId,
    appId: steam.appId ?? "",
    webApiKey: "",
  }

  return (
    <Card id="steam" tabIndex={-1}>
      <CardHeader className="flex-row items-start justify-between space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Gamepad2 className="h-5 w-5" />
            {t("title")}
          </CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </div>
        {steam.enabled && bundle.isModifiable ? (
          <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil className="mr-2 h-3.5 w-3.5" />
            {t("edit")}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 启用开关 */}
        <div className="flex items-start justify-between gap-4 rounded-md border p-3">
          <div className="space-y-0.5">
            <Label className="text-sm font-medium">{t("enableLabel")}</Label>
            <p className="text-xs text-muted-foreground">
              {steam.isSteamChannel ? t("alwaysOn") : t("enableHelp")}
            </p>
          </div>
          <Switch
            checked={steam.enabled}
            disabled={toggleDisabled}
            onCheckedChange={(next) =>
              void toggleRun({ channelId: bundle.channelId, enabled: next })
            }
          />
        </div>

        {/* 配置展示 */}
        {steam.enabled ? (
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <InfoField
              label={t("appIdLabel")}
              value={
                steam.appId ? (
                  <span className="font-mono">{steam.appId}</span>
                ) : (
                  <span className="text-muted-foreground">
                    {t("notConfigured")}
                  </span>
                )
              }
            />
            <InfoField
              label={t("apiKeyLabel")}
              value={
                steam.hasApiKey ? (
                  <Badge variant="secondary">{t("configured")}</Badge>
                ) : (
                  <span className="text-muted-foreground">
                    {t("notConfigured")}
                  </span>
                )
              }
            />
          </div>
        ) : (
          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription>{t("disabledHint")}</AlertDescription>
          </Alert>
        )}
      </CardContent>

      {editOpen ? (
        <FormDialog<UpdateSteamConfigInput, { appId: string }>
          open={editOpen}
          onOpenChange={setEditOpen}
          title={t("dialog.title")}
          description={t("dialog.description")}
          schema={
            UpdateSteamConfigSchema as unknown as z.ZodType<
              UpdateSteamConfigInput,
              z.ZodTypeDef,
              UpdateSteamConfigInput
            >
          }
          defaultValues={defaults}
          action={updateSteamConfigAction}
          submitLabel={t("dialog.save")}
          cancelLabel={t("dialog.cancel")}
          successToast={t("dialog.success")}
        >
          {(form) => {
            const control = form.control as never
            return (
              <>
                <FormField
                  control={control}
                  name="appId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("appIdLabel")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          inputMode="numeric"
                          placeholder={t("appIdPlaceholder")}
                          onChange={(e) =>
                            field.onChange(e.target.value.replace(/\D/g, ""))
                          }
                        />
                      </FormControl>
                      <FormDescription>
                        <a
                          href="https://partner.steamgames.com/apps"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          {t("appIdHelp")}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={control}
                  name="webApiKey"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("apiKeyLabel")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="password"
                          value={field.value ?? ""}
                          placeholder={
                            steam.hasApiKey
                              ? t("apiKeyPlaceholderUpdate")
                              : t("apiKeyPlaceholder")
                          }
                        />
                      </FormControl>
                      <FormDescription>
                        <a
                          href="https://steamcommunity.com/dev/apikey"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          {t("apiKeyHelp")}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <SteamVerifySection
                  appId={form.watch("appId" as never) as unknown as string}
                  webApiKey={
                    form.watch("webApiKey" as never) as unknown as
                      | string
                      | undefined
                  }
                />
              </>
            )
          }}
        </FormDialog>
      ) : null}
    </Card>
  )
}

function InfoField({
  label,
  value,
}: {
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="space-y-1 rounded-md border bg-muted/30 p-3">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="text-sm">{value}</div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Verify section                                                              */
/* -------------------------------------------------------------------------- */

/**
 * 调用 `/api/steam/validate-config` 校验当前表单里的 App ID + Web API Key。
 *
 * 注意：Steam Web API Key 存库前已加密，永远不会回传到客户端；这意味着只能在
 * 用户**刚刚**输入新 Key 的时候校验。已配置但未重新输入的情况下，按钮置灰。
 *
 * 后端 POST 返回 `{ valid, app?, error?, availableApps? }`。
 */
function SteamVerifySection({
  appId,
  webApiKey,
}: {
  appId: string
  webApiKey: string | undefined
}) {
  const t = useTranslations("dashboard.configure.auth.steam.verify")
  const [pending, setPending] = React.useState(false)
  const [result, setResult] = React.useState<
    | { kind: "ok"; appId: number; name: string; type: string }
    | { kind: "err"; message: string }
    | null
  >(null)

  // 输入变了就清除上一次结果，避免误导。
  const lastInputsRef = React.useRef<{ appId: string; key: string }>({
    appId,
    key: webApiKey ?? "",
  })
  React.useEffect(() => {
    const last = lastInputsRef.current
    if (last.appId !== appId || last.key !== (webApiKey ?? "")) {
      lastInputsRef.current = { appId, key: webApiKey ?? "" }
      setResult(null)
    }
  }, [appId, webApiKey])

  const canVerify =
    !pending && appId.length > 0 && (webApiKey?.length ?? 0) > 0

  async function handleVerify() {
    setPending(true)
    setResult(null)
    try {
      const r = await fetch("/api/steam/validate-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          steamAppId: appId,
          steamWebApiKey: webApiKey,
        }),
      })
      const body = await r.json().catch(() => ({}))
      if (r.ok && body.valid && body.app) {
        setResult({
          kind: "ok",
          appId: body.app.appId,
          name: body.app.name,
          type: body.app.type,
        })
      } else {
        const message =
          (typeof body.error === "string" && body.error) ||
          t("genericError")
        setResult({ kind: "err", message })
      }
    } catch (err) {
      setResult({
        kind: "err",
        message: err instanceof Error ? err.message : t("genericError"),
      })
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-2 rounded-md border bg-muted/20 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-sm font-medium">
            <ShieldCheck className="h-4 w-4" />
            {t("title")}
          </div>
          <p className="text-xs text-muted-foreground">{t("help")}</p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!canVerify}
          onClick={() => void handleVerify()}
        >
          {pending ? <InlineSpinner size="sm" className="mr-2" /> : null}
          {pending ? t("verifying") : t("verify")}
        </Button>
      </div>

      {result?.kind === "ok" ? (
        <Alert>
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <AlertDescription>
            <span className="font-medium">{t("success")}</span>
            <span className="ml-2 text-muted-foreground">
              {result.name} <span className="font-mono">#{result.appId}</span>
              {result.type ? ` · ${result.type}` : ""}
            </span>
          </AlertDescription>
        </Alert>
      ) : null}

      {result?.kind === "err" ? (
        <Alert variant="destructive">
          <XCircle className="h-4 w-4" />
          <AlertDescription>{result.message}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  )
}
