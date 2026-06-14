"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Loader2, Wand2, Upload, X, Download } from "lucide-react"
import {
  Button,
  Label,
  Textarea,
  cn,
} from "@playkit/ui"
import type { ImageSize } from "playkit-sdk"
import { useImageClient } from "./sdk-provider"
import type { ModelRow } from "../_types"

interface Props {
  model: ModelRow | null
}

const SIZES: ImageSize[] = [
  "256x256",
  "512x512",
  "1024x1024",
  "1792x1024",
  "1024x1792",
]

type Result = {
  base64: string
  prompt: string
  revisedPrompt?: string
  size?: ImageSize
  generatedAt: number
}

/**
 * Image generation panel.
 *
 * Dog-foods the JS SDK: `useImageClient(modelName)` returns an `ImageClient`
 * equivalent to `new PlayKitSDK(...).createImageClient(modelName)`. The call
 * `client.generateImage({ prompt, size, images? })` hits the same
 * /ai/{gameId}/v2/image endpoint a real developer would.
 */
export function ImagePanel({ model }: Props) {
  const t = useTranslations("dashboard.models.imagePanel")
  const client = useImageClient(model?.modelName ?? null)
  const [prompt, setPrompt] = React.useState("")
  const [size, setSize] = React.useState<ImageSize>("1024x1024")
  const [transparent, setTransparent] = React.useState(false)
  const [inputImage, setInputImage] = React.useState<{
    data: string
    mediaType: string
  } | null>(null)
  const [result, setResult] = React.useState<Result | null>(null)
  const [isGenerating, setIsGenerating] = React.useState(false)
  const [error, setError] = React.useState<Error | null>(null)
  const fileInputRef = React.useRef<HTMLInputElement>(null)

  const onUpload = React.useCallback((file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result as string
      const comma = dataUrl.indexOf(",")
      if (comma === -1) return
      setInputImage({
        data: dataUrl.slice(comma + 1),
        mediaType: file.type || "image/png",
      })
    }
    reader.readAsDataURL(file)
  }, [])

  const onGenerate = React.useCallback(async () => {
    if (!client || !prompt.trim() || isGenerating) return
    setIsGenerating(true)
    setError(null)
    try {
      const img = await client.generateImage({
        prompt: prompt.trim(),
        size,
        transparent: transparent || undefined,
        images: inputImage ? [inputImage] : undefined,
      })
      setResult({
        base64: img.base64,
        prompt: img.originalPrompt,
        revisedPrompt: img.revisedPrompt,
        size: img.size,
        generatedAt: img.generatedAt,
      })
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)))
    } finally {
      setIsGenerating(false)
    }
  }, [client, prompt, size, transparent, inputImage, isGenerating])

  const onDownload = React.useCallback(() => {
    if (!result) return
    const link = document.createElement("a")
    link.href = `data:image/png;base64,${result.base64}`
    link.download = `playkit-${result.generatedAt}.png`
    link.click()
  }, [result])

  if (!model) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
        {t("emptyModelHint")}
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
          <div>
            <Label className="mb-1 block text-[12px]">{t("size")}</Label>
            <select
              value={size}
              onChange={(e) => setSize(e.target.value as ImageSize)}
              className="h-8 w-full rounded-md border bg-background px-2 text-[12px]"
            >
              {SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center justify-between text-[12px]">
            <span>{t("transparentBackground")}</span>
            <input
              type="checkbox"
              checked={transparent}
              onChange={(e) => setTransparent(e.target.checked)}
              className="h-4 w-4"
            />
          </label>

          <div>
            <Label className="mb-1 block text-[12px]">{t("inputImage")}</Label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) onUpload(f)
              }}
            />
            {inputImage ? (
              <div className="relative">
                <img
                  src={`data:${inputImage.mediaType};base64,${inputImage.data}`}
                  alt={t("inputImageAlt")}
                  className="h-32 w-full rounded-md border object-contain"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1 h-6 w-6"
                  onClick={() => setInputImage(null)}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="h-8 w-full gap-1 text-[12px]"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3 w-3" />
                {t("uploadImage")}
              </Button>
            )}
          </div>

          <div className="flex flex-1 flex-col">
            <Label className="mb-1 block text-[12px]">{t("prompt")}</Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={t("promptPlaceholder")}
              className="min-h-[120px] flex-1 resize-none text-[12px]"
            />
          </div>

          <Button
            onClick={onGenerate}
            disabled={!client || !prompt.trim() || isGenerating}
            className="h-9 gap-1 text-[12px]"
          >
            {isGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wand2 className="h-3.5 w-3.5" />
            )}
            {t("generate")}
          </Button>

          {error && (
            <div className="rounded-md border border-destructive bg-destructive/10 p-2 text-[11px] text-destructive">
              {error.message}
            </div>
          )}
        </div>

        {/* Right: result */}
        <div className="flex flex-1 items-center justify-center p-4">
          {result ? (
            <div className="flex max-h-full max-w-full flex-col items-center gap-2">
              <img
                src={`data:image/png;base64,${result.base64}`}
                alt={result.prompt}
                className={cn(
                  "max-h-[calc(100dvh-15rem)] max-w-full rounded-md object-contain",
                  transparent && "bg-[conic-gradient(at_50%_50%,#fff_25%,#eee_25%_50%,#fff_50%_75%,#eee_75%)] [background-size:16px_16px]",
                )}
              />
              <div className="flex w-full items-center justify-between text-[11px] text-muted-foreground">
                <span className="truncate">
                  {result.revisedPrompt && result.revisedPrompt !== result.prompt
                    ? `↻ ${result.revisedPrompt}`
                    : result.prompt}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 gap-1 text-[11px]"
                  onClick={onDownload}
                >
                  <Download className="h-3 w-3" />
                  {t("download")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="text-center text-[12px] text-muted-foreground">
              {isGenerating ? t("generating") : t("emptyResultHint")}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
