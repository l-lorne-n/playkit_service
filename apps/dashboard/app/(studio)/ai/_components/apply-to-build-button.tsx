"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Check, Plug } from "lucide-react"
import { Button } from "@playkit/ui"
import { ConfirmDialog } from "@playkit/console/components"
import { setBuildDefaultModelAction, unsetBuildDefaultModelAction } from "../_actions"
import type { BuildSummary, ModelCapability, ModelRow } from "../_types"

interface Props {
  model: ModelRow | null
  capability: ModelCapability
  currentBuildId: string | null
  builds: BuildSummary[]
  isApplied: boolean
  onApplied: (info: { modelName: string; modelGroupId: string }) => void
  onUnapplied: () => void
}

export function ApplyToBuildButton({
  model,
  capability,
  currentBuildId,
  builds,
  isApplied,
  onApplied,
  onUnapplied,
}: Props) {
  const t = useTranslations("studio.ai.apply")
  const [confirmOpen, setConfirmOpen] = React.useState(false)
  const [unsetOpen, setUnsetOpen] = React.useState(false)

  const currentBuild = builds.find((b) => b.id === currentBuildId) ?? null
  const disabled = !model || !currentBuild || !model.modelGroupId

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
            build: currentBuild?.name ?? "",
          })}
          confirmLabel={t("unsetConfirm")}
          cancelLabel={t("cancel")}
          variant="destructive"
          successToast={t("successUnset")}
          action={() => unsetBuildDefaultModelAction({ buildId: currentBuildId!, capability })}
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
          build: currentBuild?.name ?? "",
        })}
        confirmLabel={t("setConfirm")}
        cancelLabel={t("cancel")}
        successToast={t("successSet")}
        action={() =>
          setBuildDefaultModelAction({
            buildId: currentBuild!.id,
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
