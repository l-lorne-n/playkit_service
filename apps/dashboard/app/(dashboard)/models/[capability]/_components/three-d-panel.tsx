"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { useTranslations } from "next-intl"
import { Loader2, Box, Download } from "lucide-react"
import { Button, Label, Textarea } from "@playkit/ui"
import { use3DGeneration, type Task3DState } from "../_lib/use-3d-generation"
import type { ModelRow } from "../_types"

// Lazy-load the three.js viewer: it (and drei/fiber) only needs to ship once a
// 3D result actually renders, not on every playground page load.
const ModelViewer3D = dynamic(() => import("./model-viewer-3d"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center rounded-md border">
      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
    </div>
  ),
})

interface Props {
  model: ModelRow | null
  gameId: string
}

/**
 * 3D generation panel.
 *
 * The PlayKit JS SDK does not yet have a `ThreeDClient`, so this panel goes
 * around the SDK and `fetch`es `/ai/<gameId>/v2/3d` + polls the task endpoint
 * directly. It reuses the same opaque developer token the SDK uses (passed in
 * via the playground token context), so auth + billing are identical to an
 * SDK call. Once SDK ships ThreeDClient, only the `use3DGeneration` hook needs
 * to change — the rest of this file stays the same.
 */
export function ThreeDPanel({ model, gameId }: Props) {
  const t = useTranslations("dashboard.models.threeDPanel")
  const [prompt, setPrompt] = React.useState("")
  const [negativePrompt, setNegativePrompt] = React.useState("")
  const { start, state, reset } = use3DGeneration({
    gameId,
    modelName: model?.modelName ?? null,
  })

  const onGenerate = React.useCallback(() => {
    if (!model || !prompt.trim() || state.kind === "running") return
    void start({ prompt: prompt.trim(), negativePrompt: negativePrompt.trim() || undefined })
  }, [model, prompt, negativePrompt, state.kind, start])

  if (!model) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
        {t("emptySelectModel")}
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center border-b px-3">
        <span className="text-[12px] font-medium">{model.modelName}</span>
        {model.series && (
          <span className="ml-2 text-[11px] text-muted-foreground">
            {model.series}
          </span>
        )}
      </div>

      {/* Mobile: stack vertically — output on top, input panel pinned at the
          bottom (flex-col-reverse keeps the result, last in the DOM, on top).
          Desktop (md+): original left config / right result split. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse md:flex-row">
        {/* Input panel (bottom on mobile, left on desktop) — min-h-0 +
            overflow-y-auto so the controls scroll inside the fixed-height
            playground slot instead of being clipped (the parent shell wraps
            this panel in overflow-hidden). */}
        <div className="flex w-full max-h-[60%] min-h-0 shrink-0 flex-col gap-3 overflow-y-auto border-t p-3 md:max-h-none md:w-72 md:border-r md:border-t-0">
          <div className="flex flex-col">
            <Label className="mb-1 block text-[12px]">{t("promptLabel")}</Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={t("promptPlaceholder")}
              className="min-h-[100px] resize-none text-[12px]"
            />
          </div>

          <div className="flex flex-col">
            <Label className="mb-1 block text-[12px]">
              {t("negativePromptLabel")}{" "}
              <span className="text-muted-foreground">{t("optional")}</span>
            </Label>
            <Textarea
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
              placeholder={t("negativePromptPlaceholder")}
              className="min-h-[60px] resize-none text-[12px]"
            />
          </div>

          <Button
            onClick={onGenerate}
            disabled={!prompt.trim() || state.kind === "running"}
            className="h-9 gap-1 text-[12px]"
          >
            {state.kind === "running" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Box className="h-3.5 w-3.5" />
            )}
            {t("generate")}
          </Button>

          {state.kind === "error" && (
            <div className="rounded-md border border-destructive bg-destructive/10 p-2 text-[11px] text-destructive">
              {state.message}
            </div>
          )}

          {(state.kind === "success" || state.kind === "error") && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-[12px]"
              onClick={reset}
            >
              {t("newRound")}
            </Button>
          )}
        </div>

        {/* Right: result */}
        <div className="flex flex-1 items-center justify-center p-4">
          <Result3D state={state} />
        </div>
      </div>
    </div>
  )
}

function Result3D({ state }: { state: Task3DState }) {
  const t = useTranslations("dashboard.models.threeDPanel")
  if (state.kind === "idle") {
    return (
      <div className="text-center text-[12px] text-muted-foreground">
        {t("idleHint")}
      </div>
    )
  }
  if (state.kind === "running") {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <div className="text-[12px]">
          <div className="font-medium">
            {state.status === "queued" ? t("queued") : t("generating")}
          </div>
          <div className="text-muted-foreground">
            {state.progress !== undefined
              ? t("progressPercent", { n: state.progress })
              : t("pleaseWait")}
          </div>
        </div>
      </div>
    )
  }
  if (state.kind === "error") {
    return (
      <div className="text-center text-[12px] text-destructive">
        {state.message}
      </div>
    )
  }
  // success
  const output = state.output as Record<string, unknown> | undefined
  if (!output) {
    return (
      <div className="text-center text-[12px] text-muted-foreground">
        {t("noOutput")}
      </div>
    )
  }
  // Tripo (and the 302.ai relay) return these keys as plain string URLs;
  // `pbr_model` is the GLB, `rendered_image` is a webp turntable render of the
  // mesh, `generated_image` is the source text2image. Keep object/legacy
  // shapes as fallbacks so a future provider with a different shape still works.
  const pbr = output.pbr_model
  const modelUrl =
    (typeof pbr === "string" ? pbr : (pbr as { url?: string } | undefined)?.url) ??
    (output.model_url as string | undefined) ??
    (output.model as string | undefined)
  const previewUrl =
    (output.rendered_image as string | undefined) ??
    (output.generated_image as string | undefined) ??
    (output.rendered_image_url as string | undefined) ??
    (output.preview_url as string | undefined) ??
    (output.image as string | undefined)

  return (
    <div className="flex h-full max-h-full w-full max-w-full flex-col items-center justify-center gap-3">
      {modelUrl ? (
        <div className="h-[clamp(260px,58vh,560px)] w-full max-w-xl">
          <ModelViewer3D url={modelUrl} poster={previewUrl} />
        </div>
      ) : previewUrl ? (
        <img
          src={previewUrl}
          alt={t("previewAlt")}
          className="max-h-[calc(100dvh-15rem)] max-w-full rounded-md object-contain"
        />
      ) : (
        <div className="rounded-md border p-6 text-center text-[12px] text-muted-foreground">
          {t("noPreview")}
        </div>
      )}
      {modelUrl && (
        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-8 gap-1 text-[12px]"
        >
          <a href={modelUrl} download target="_blank" rel="noopener noreferrer">
            <Download className="h-3 w-3" />
            {t("downloadModel")}
          </a>
        </Button>
      )}
      <details className="w-full max-w-md text-[11px]">
        <summary className="cursor-pointer text-muted-foreground">{t("rawOutput")}</summary>
        <pre className="mt-1 max-h-40 overflow-auto rounded-md border bg-muted/50 p-2 text-[10px]">
          {JSON.stringify(output, null, 2)}
        </pre>
      </details>
    </div>
  )
}
