"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Check, Plug } from "lucide-react"
import { Button } from "@playkit/ui"
import { ConfirmDialog } from "@playkit/console/components"
import { setChannelDefaultModelAction, unsetChannelDefaultModelAction } from "../_actions"
import type { ChannelSummary, ModelCapability, ModelRow } from "../_types"

interface Props {
  model: ModelRow | null
  capability: ModelCapability
  currentChannelId: string | null
  channels: ChannelSummary[]
  isApplied: boolean
  onApplied: (info: { modelName: string; modelGroupId: string }) => void
  onUnapplied: () => void
}

export function ApplyToChannelButton({
  model,
  capability,
  currentChannelId,
  channels,
  isApplied,
  onApplied,
  onUnapplied,
}: Props) {
  const t = useTranslations("dashboard.aiStudio.apply")
  const [confirmOpen, setConfirmOpen] = React.useState(false)
  const [unsetOpen, setUnsetOpen] = React.useState(false)

  const currentChannel = channels.find((b) => b.id === currentChannelId) ?? null
  const disabled = !model || !currentChannel || !model.modelGroupId

  if (isApplied) {
    return (
      <>
        <Button
          variant="outline"
          size="sm"
          className="h-7 w-full gap-1 text-[11px]"
          onClick={() => setUnsetOpen(true)}
        >
          <Check className="h-3 w-3 text-emerald-500" />
          {t("applied")}
        </Button>
        <ConfirmDialog
          open={unsetOpen}
          onOpenChange={setUnsetOpen}
          title={t("unsetTitle")}
          description={t("unsetDescription", {
            capability: t(`capability.${capability}`),
            channel: currentChannel?.name ?? "",
          })}
          confirmLabel={t("unsetConfirm")}
          cancelLabel={t("cancel")}
          variant="destructive"
          successToast={t("successUnset")}
          action={() => unsetChannelDefaultModelAction({ channelId: currentChannelId!, capability })}
          onSuccess={() => onUnapplied()}
        />
      </>
    )
  }

  return (
    <>
      <Button
        size="sm"
        className="h-7 w-full gap-1 text-[11px]"
        disabled={disabled}
        onClick={() => setConfirmOpen(true)}
      >
        <Plug className="h-3 w-3" />
        {t("cta")}
      </Button>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t("setTitle")}
        description={t("setDescription", {
          model: model?.modelName ?? "",
          capability: t(`capability.${capability}`),
          channel: currentChannel?.name ?? "",
        })}
        confirmLabel={t("setConfirm")}
        cancelLabel={t("cancel")}
        successToast={t("successSet")}
        action={() =>
          setChannelDefaultModelAction({
            channelId: currentChannel!.id,
            capability,
            modelGroupId: model!.modelGroupId!,
            modelName: model!.modelName,
          })
        }
        onSuccess={() =>
          onApplied({ modelName: model!.modelName, modelGroupId: model!.modelGroupId! })
        }
      />
    </>
  )
}
