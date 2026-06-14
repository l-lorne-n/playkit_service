"use client"

import * as React from "react"
import { Loader2, Upload, FileAudio, Copy } from "lucide-react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { Button, Label, Textarea } from "@playkit/ui"
import type { TranscriptionResult } from "playkit-sdk"
import { useTranscriptionClient } from "./sdk-provider"
import type { ModelRow } from "../_types"

interface Props {
  model: ModelRow | null
}

/**
 * Voice (audio → text) panel.
 *
 * Dog-foods the JS SDK: `useTranscriptionClient(modelName)` returns a
 * `TranscriptionClient` equivalent to `new PlayKitSDK(...).createTranscriptionClient(modelName)`.
 * `client.transcribeBlob(file)` hits /ai/{gameId}/v2/audio/transcriptions.
 */
export function VoicePanel({ model }: Props) {
  const t = useTranslations("dashboard.models.voicePanel")
  const client = useTranscriptionClient(model?.modelName ?? null)
  const [file, setFile] = React.useState<File | null>(null)
  const [language, setLanguage] = React.useState<string>("")
  const [prompt, setPrompt] = React.useState<string>("")
  const [result, setResult] = React.useState<TranscriptionResult | null>(null)
  const [isLoading, setIsLoading] = React.useState(false)
  const [error, setError] = React.useState<Error | null>(null)
  const fileInputRef = React.useRef<HTMLInputElement>(null)

  const onTranscribe = React.useCallback(async () => {
    if (!client || !file || isLoading) return
    setIsLoading(true)
    setError(null)
    try {
      const res = await client.transcribeBlob(file, {
        language: language.trim() || undefined,
        prompt: prompt.trim() || undefined,
      })
      setResult(res)
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)))
    } finally {
      setIsLoading(false)
    }
  }, [client, file, language, prompt, isLoading])

  const onCopy = React.useCallback(() => {
    if (!result) return
    void navigator.clipboard.writeText(result.text)
    toast.success(t("copied"))
  }, [result, t])

  if (!model) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
        {t("selectModel")}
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
            <Label className="mb-1 block text-[12px]">{t("audioFile")}</Label>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.flac"
              hidden
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            {file ? (
              <div className="flex items-center gap-2 rounded-md border p-2 text-[12px]">
                <FileAudio className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{file.name}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {(file.size / 1024).toFixed(1)} KB
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {t("change")}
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
                {t("selectAudio")}
              </Button>
            )}
          </div>

          <div>
            <Label className="mb-1 block text-[12px]">
              {t("language")}{" "}
              <span className="text-muted-foreground">{t("languageHint")}</span>
            </Label>
            <input
              type="text"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder={t("languagePlaceholder")}
              className="h-8 w-full rounded-md border bg-background px-2 text-[12px]"
            />
          </div>

          <div className="flex flex-1 flex-col">
            <Label className="mb-1 block text-[12px]">
              {t("prompt")}{" "}
              <span className="text-muted-foreground">{t("promptHint")}</span>
            </Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={t("promptPlaceholder")}
              className="min-h-[60px] flex-1 resize-none text-[12px]"
            />
          </div>

          <Button
            onClick={onTranscribe}
            disabled={!client || !file || isLoading}
            className="h-9 gap-1 text-[12px]"
          >
            {isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileAudio className="h-3.5 w-3.5" />
            )}
            {t("transcribe")}
          </Button>

          {error && (
            <div className="rounded-md border border-destructive bg-destructive/10 p-2 text-[11px] text-destructive">
              {error.message}
            </div>
          )}
        </div>

        {/* Right: result */}
        <div className="flex flex-1 flex-col p-4">
          {result ? (
            <>
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[11px] text-muted-foreground">
                  {result.language && (
                    <span className="mr-3">
                      {t("resultLanguage", { language: result.language })}
                    </span>
                  )}
                  {result.durationInSeconds !== undefined && (
                    <span>
                      {t("resultDuration", {
                        duration: result.durationInSeconds.toFixed(1),
                      })}
                    </span>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 text-[11px]"
                  onClick={onCopy}
                >
                  <Copy className="h-3 w-3" />
                  {t("copy")}
                </Button>
              </div>

              <div className="mb-4 whitespace-pre-wrap rounded-md border p-3 text-[13px] leading-relaxed">
                {result.text}
              </div>

              {result.segments && result.segments.length > 0 && (
                <div className="flex-1 overflow-y-auto">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("segments", { count: result.segments.length })}
                  </div>
                  <div className="flex flex-col gap-1">
                    {result.segments.map((seg, idx) => (
                      <div
                        key={idx}
                        className="flex gap-2 rounded-md border px-2 py-1 text-[12px]"
                      >
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {seg.start.toFixed(1)}–{seg.end.toFixed(1)}s
                        </span>
                        <span className="min-w-0 flex-1">{seg.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex h-full items-center justify-center text-center text-[12px] text-muted-foreground">
              {isLoading ? t("transcribing") : t("emptyState")}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
