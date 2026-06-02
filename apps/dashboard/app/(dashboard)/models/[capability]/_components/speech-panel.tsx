"use client"

import * as React from "react"
import { Loader2, Volume2, Download } from "lucide-react"
import { Button, Label, Textarea } from "@playkit/ui"
import { MINIMAX_VOICE_GROUPS } from "@playkit/common/minimax-voices"
import type { TTSResult } from "playkit-sdk"
import { useTTSClient } from "./sdk-provider"
import type { ModelRow } from "../_types"

interface Props {
  model: ModelRow | null
}

/** Hard cap enforced by the synthesis endpoint. */
const MAX_CHARS = 10000

/**
 * Speech (text → audio) panel.
 *
 * Dog-foods the JS SDK: `useTTSClient(modelName)` returns a `TTSClient`
 * equivalent to `new PlayKitSDK(...).createTTSClient(modelName)`.
 * `client.synthesize({ text })` hits /ai/{gameId}/v2/audio/speech and returns
 * raw audio bytes; we wrap them in a Blob URL for playback and download.
 */
export function SpeechPanel({ model }: Props) {
  const client = useTTSClient(model?.modelName ?? null)
  const [text, setText] = React.useState<string>("")
  const [voice, setVoice] = React.useState<string>("")
  const [speed, setSpeed] = React.useState<string>("")
  const [result, setResult] = React.useState<TTSResult | null>(null)
  const [audioUrl, setAudioUrl] = React.useState<string | null>(null)
  const [isLoading, setIsLoading] = React.useState(false)
  const [error, setError] = React.useState<Error | null>(null)
  const audioRef = React.useRef<HTMLAudioElement>(null)

  // Release the previous object URL whenever it is replaced or the panel unmounts.
  React.useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl)
    }
  }, [audioUrl])

  const onSynthesize = React.useCallback(async () => {
    if (!client || !text.trim() || isLoading) return
    setIsLoading(true)
    setError(null)
    try {
      const speedNum = speed.trim() ? Number(speed) : undefined
      const res = await client.synthesize({
        text: text.trim(),
        voice: voice.trim() || undefined,
        speed:
          speedNum !== undefined && Number.isFinite(speedNum)
            ? speedNum
            : undefined,
      })
      const type = res.format.includes("/") ? res.format : "audio/mpeg"
      const url = URL.createObjectURL(new Blob([res.audio], { type }))
      setResult(res)
      setAudioUrl(url)
      // Autoplay the fresh clip once the <audio> src has been swapped.
      requestAnimationFrame(() => {
        audioRef.current?.load()
        void audioRef.current?.play().catch(() => {
          /* autoplay may be blocked; the user can press play */
        })
      })
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)))
    } finally {
      setIsLoading(false)
    }
  }, [client, text, voice, speed, isLoading])

  if (!model) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
        从左侧选择一个语音模型开始
      </div>
    )
  }

  const overLimit = text.length > MAX_CHARS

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
          <div className="flex flex-1 flex-col">
            <Label className="mb-1 block text-[12px]">文本</Label>
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="输入要合成语音的文本…"
              className="min-h-[120px] flex-1 resize-none text-[12px]"
            />
            <div
              className={`mt-1 text-right text-[10px] tabular-nums ${
                overLimit ? "text-destructive" : "text-muted-foreground"
              }`}
            >
              {text.length} / {MAX_CHARS}
            </div>
          </div>

          <div>
            <Label className="mb-1 block text-[12px]">
              音色 <span className="text-muted-foreground">(留空用默认)</span>
            </Label>
            <select
              value={voice}
              onChange={(e) => setVoice(e.target.value)}
              className="h-8 w-full rounded-md border bg-background px-2 text-[12px]"
            >
              <option value="">默认音色</option>
              {MINIMAX_VOICE_GROUPS.map((group) => (
                <optgroup key={group.language} label={group.language}>
                  {group.voiceIds.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div>
            <Label className="mb-1 block text-[12px]">
              语速 <span className="text-muted-foreground">(0.5–2，留空为 1)</span>
            </Label>
            <input
              type="number"
              step="0.1"
              min="0.5"
              max="2"
              value={speed}
              onChange={(e) => setSpeed(e.target.value)}
              placeholder="1.0"
              className="h-8 w-full rounded-md border bg-background px-2 text-[12px]"
            />
          </div>

          <Button
            onClick={onSynthesize}
            disabled={!client || !text.trim() || overLimit || isLoading}
            className="h-9 gap-1 text-[12px]"
          >
            {isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
            合成
          </Button>

          {error && (
            <div className="rounded-md border border-destructive bg-destructive/10 p-2 text-[11px] text-destructive">
              {error.message}
            </div>
          )}
        </div>

        {/* Right: result */}
        <div className="flex flex-1 flex-col p-4">
          {result && audioUrl ? (
            <>
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[11px] text-muted-foreground">
                  <span className="mr-3">计费字符：{result.usageCharacters}</span>
                  {result.audioLengthMs !== undefined && (
                    <span>时长：{(result.audioLengthMs / 1000).toFixed(1)}s</span>
                  )}
                </div>
                <a
                  href={audioUrl}
                  download={`speech.${
                    result.format.includes("wav")
                      ? "wav"
                      : result.format.includes("flac")
                        ? "flac"
                        : "mp3"
                  }`}
                  className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Download className="h-3 w-3" />
                  下载
                </a>
              </div>

              <audio
                ref={audioRef}
                src={audioUrl}
                controls
                className="w-full"
              />
            </>
          ) : (
            <div className="flex h-full items-center justify-center text-center text-[12px] text-muted-foreground">
              {isLoading ? "合成中…" : "输入文本后点击「合成」"}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
