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
  Input,
  Label,
  Switch,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import { useAction } from "@playkit/console/hooks"
import { ExternalLink, Gamepad2, Info, Pencil } from "lucide-react"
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
    <Card>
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
