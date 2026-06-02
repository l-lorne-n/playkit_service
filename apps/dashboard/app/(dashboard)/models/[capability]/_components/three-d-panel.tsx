"use client"

import * as React from "react"
import { Loader2, Box, Download } from "lucide-react"
import { Button, Label, Textarea } from "@playkit/ui"
import { use3DGeneration, type Task3DState } from "../_lib/use-3d-generation"
import type { ModelRow } from "../_types"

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
        从左侧选择一个 3D 模型开始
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
            <Label className="mb-1 block text-[12px]">Prompt</Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="A futuristic robot wielding a glowing sword…"
              className="min-h-[100px] resize-none text-[12px]"
            />
          </div>

          <div className="flex flex-col">
            <Label className="mb-1 block text-[12px]">
              负向提示 <span className="text-muted-foreground">(可选)</span>
            </Label>
            <Textarea
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
              placeholder="low quality, blurry…"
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
            生成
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
              新一轮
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
  if (state.kind === "idle") {
    return (
      <div className="text-center text-[12px] text-muted-foreground">
        填入 Prompt 并点击「生成」
      </div>
    )
  }
  if (state.kind === "running") {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <div className="text-[12px]">
          <div className="font-medium">
            {state.status === "queued" ? "排队中" : "生成中"}
          </div>
          <div className="text-muted-foreground">
            {state.progress !== undefined ? `${state.progress}%` : "请稍候…"}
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
        任务完成，但没有返回输出
      </div>
    )
  }
  const modelUrl =
    (output.model_url as string | undefined) ??
    (output.pbr_model as { url?: string } | undefined)?.url ??
    (output.model as string | undefined)
  const previewUrl =
    (output.rendered_image_url as string | undefined) ??
    (output.preview_url as string | undefined) ??
    (output.image as string | undefined)

  return (
    <div className="flex max-h-full max-w-full flex-col items-center gap-3">
      {previewUrl ? (
        <img
          src={previewUrl}
          alt="3D preview"
          className="max-h-[calc(100dvh-15rem)] max-w-full rounded-md object-contain"
        />
      ) : (
        <div className="rounded-md border p-6 text-center text-[12px] text-muted-foreground">
          (无预览图)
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
            下载模型
          </a>
        </Button>
      )}
      <details className="w-full max-w-md text-[11px]">
        <summary className="cursor-pointer text-muted-foreground">原始 output</summary>
        <pre className="mt-1 max-h-40 overflow-auto rounded-md border bg-muted/50 p-2 text-[10px]">
          {JSON.stringify(output, null, 2)}
        </pre>
      </details>
    </div>
  )
}
