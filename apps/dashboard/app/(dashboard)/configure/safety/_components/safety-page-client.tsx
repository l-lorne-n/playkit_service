"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Label,
  RadioGroup,
  RadioGroupItem,
  Switch,
} from "@playkit/ui"
import { useAction } from "@playkit/console/hooks"
import { Info, Shield, ShieldAlert, ShieldCheck } from "lucide-react"
import { ChannelPicker } from "../../_lib/no-channel"
import type { ModerationStrategy, SafetyBundle } from "../_types"
import {
  setBlockPlayerAccessAction,
  updateInputModerationAction,
  updateOutputModerationAction,
} from "../_actions"

type Props = {
  bundle: SafetyBundle
  channels: { id: string; name: string; channelType: string | null }[]
}

type Direction = "input" | "output"

export function SafetyPageClient({ bundle, channels }: Props) {
  const t = useTranslations("dashboard.configure.safety")

  return (
    <div className="space-y-4">
      <ChannelPicker channels={channels} currentChannelId={bundle.channelId} />

      <ModerationCard
        direction="input"
        bundle={bundle}
        title={t("input.title")}
        description={t("input.description")}
        icon={<Shield className="h-5 w-5" />}
      />

      <ModerationCard
        direction="output"
        bundle={bundle}
        title={t("output.title")}
        description={t("output.description")}
        icon={<ShieldCheck className="h-5 w-5" />}
      />

      <BlockAccessCard bundle={bundle} />

      {!bundle.isModifiable ? (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertDescription>{t("readOnlyNotice")}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Moderation card (shared between input + output)                            */
/* -------------------------------------------------------------------------- */

function ModerationCard({
  direction,
  bundle,
  title,
  description,
  icon,
}: {
  direction: Direction
  bundle: SafetyBundle
  title: string
  description: string
  icon: React.ReactNode
}) {
  const t = useTranslations("dashboard.configure.safety")
  const tc = useTranslations("common")
  const initialEnabled =
    direction === "input"
      ? bundle.enableInputModeration
      : bundle.enableOutputModeration
  const initialStrategy =
    direction === "input"
      ? bundle.inputModerationStrategy
      : bundle.outputModerationStrategy

  const [enabled, setEnabled] = React.useState<boolean>(initialEnabled)
  const [strategy, setStrategy] =
    React.useState<ModerationStrategy>(initialStrategy)

  // 保持与服务器快照一致；外部刷新后同步本地草稿。
  React.useEffect(() => {
    setEnabled(initialEnabled)
    setStrategy(initialStrategy)
  }, [initialEnabled, initialStrategy])

  const action =
    direction === "input"
      ? updateInputModerationAction
      : updateOutputModerationAction

  const { run, isPending } = useAction(action, {
    successToast: t("saveSuccess"),
    errorToast: true,
  })

  const dirty = enabled !== initialEnabled || strategy !== initialStrategy

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-start justify-between gap-4 rounded-md border p-3">
          <div className="space-y-0.5">
            <Label className="text-sm font-medium">{t("enableLabel")}</Label>
            <p className="text-xs text-muted-foreground">
              {direction === "input"
                ? t("input.enableHelp")
                : t("output.enableHelp")}
            </p>
          </div>
          <Switch
            checked={enabled}
            disabled={!bundle.isModifiable || isPending}
            onCheckedChange={(next) => setEnabled(next)}
          />
        </div>

        {enabled ? (
          <div className="space-y-3 rounded-md border p-3">
            <Label className="text-sm font-medium">{t("strategyLabel")}</Label>
            <RadioGroup
              value={strategy}
              onValueChange={(v) => setStrategy(v as ModerationStrategy)}
              disabled={!bundle.isModifiable || isPending}
              className="grid gap-2"
            >
              <StrategyOption
                value="error"
                inputId={`${direction}-strategy-error`}
                title={t("strategy.error")}
                description={t("strategy.errorHelp")}
                tone="destructive"
              />
              <StrategyOption
                value="warn"
                inputId={`${direction}-strategy-warn`}
                title={t("strategy.warn")}
                description={t("strategy.warnHelp")}
                tone="warn"
              />
              <StrategyOption
                value="pass"
                inputId={`${direction}-strategy-pass`}
                title={t("strategy.pass")}
                description={t("strategy.passHelp")}
                tone="muted"
              />
            </RadioGroup>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-3">
          {dirty && (
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
              {tc("unsavedChanges")}
            </span>
          )}
          <Button
            size="sm"
            disabled={!bundle.isModifiable || isPending || !dirty}
            onClick={() =>
              void run({
                channelId: bundle.channelId,
                enabled,
                strategy,
              })
            }
          >
            {isPending ? t("saving") : t("save")}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function StrategyOption({
  value,
  inputId,
  title,
  description,
  tone,
}: {
  value: ModerationStrategy
  inputId: string
  title: string
  description: string
  tone: "destructive" | "warn" | "muted"
}) {
  const toneClass =
    tone === "destructive"
      ? "text-destructive"
      : tone === "warn"
        ? "text-amber-600 dark:text-amber-400"
        : "text-muted-foreground"
  return (
    <Label
      htmlFor={inputId}
      className="flex cursor-pointer items-start gap-3 rounded-md border bg-background p-3 hover:bg-muted/40"
    >
      <RadioGroupItem id={inputId} value={value} className="mt-0.5" />
      <div className="space-y-1">
        <div className={`text-sm font-medium ${toneClass}`}>{title}</div>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
    </Label>
  )
}

/* -------------------------------------------------------------------------- */
/* Block player AI access                                                     */
/* -------------------------------------------------------------------------- */

function BlockAccessCard({ bundle }: { bundle: SafetyBundle }) {
  const t = useTranslations("dashboard.configure.safety")
  const tc = useTranslations("common")
  const [blocked, setBlocked] = React.useState<boolean>(
    bundle.blockPlayerAiAccess,
  )

  React.useEffect(() => {
    setBlocked(bundle.blockPlayerAiAccess)
  }, [bundle.blockPlayerAiAccess])

  const { run, isPending } = useAction(setBlockPlayerAccessAction, {
    successToast: t("saveSuccess"),
    errorToast: true,
  })

  const dirty = blocked !== bundle.blockPlayerAiAccess

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldAlert className="h-5 w-5" />
          {t("block.title")}
        </CardTitle>
        <CardDescription>{t("block.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-start justify-between gap-4 rounded-md border p-3">
          <div className="space-y-0.5">
            <Label className="text-sm font-medium">{t("block.toggle")}</Label>
            <p className="text-xs text-muted-foreground">
              {t("block.toggleHelp")}
            </p>
          </div>
          <Switch
            checked={blocked}
            disabled={!bundle.isModifiable || isPending}
            onCheckedChange={setBlocked}
          />
        </div>

        <div className="flex items-center justify-end gap-3">
          {dirty && (
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
              {tc("unsavedChanges")}
            </span>
          )}
          <Button
            size="sm"
            disabled={!bundle.isModifiable || isPending || !dirty}
            onClick={() =>
              void run({
                channelId: bundle.channelId,
                blocked,
              })
            }
          >
            {isPending ? t("saving") : t("save")}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
