"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Loader2, Volume2, Download, Captions } from "lucide-react"
import { Button, Input, Label, Textarea } from "@playkit/ui"
import { MINIMAX_VOICE_GROUPS } from "@playkit/common/minimax-voices"
import type { TTSResult, Alignment } from "playkit-sdk"
import { useTTSClient } from "./sdk-provider"
import type { ModelRow } from "../_types"

interface Props {
  model: ModelRow | null
  titleId?: string | null
}

type CustomVoiceOption = {
  id: string
  voice_id: string
  name: string
  is_linked?: boolean
  default_settings?: {
    speed?: number
    volume?: number
    pitch?: number
    emotion?: string
  } | null
}

/** Hard cap enforced by the synthesis endpoint. */
const MAX_CHARS = 10000

function shortVoiceId(voiceId: string) {
  return voiceId.length > 10 ? voiceId.slice(-10) : voiceId
}

function customVoiceLabel(
  item: CustomVoiceOption,
  t: ReturnType<typeof useTranslations>,
) {
  if (!item.is_linked) return item.name
  return t("customVoiceLinkedLabel", {
    name: item.name,
    voiceId: shortVoiceId(item.voice_id),
  })
}

/**
 * Speech (text → audio) panel.
 *
 * Dog-foods the JS SDK: `useTTSClient(modelName)` returns a `TTSClient`.
 * `client.synthesize({ text })` returns raw audio bytes; when "字幕时间戳" is on
 * (and the model supports it) we instead call `synthesizeWithTimestamps`, which
 * returns the audio plus word-level `alignment` — rendered as a karaoke-style
 * highlight synced to playback.
 */
export function SpeechPanel({ model, titleId }: Props) {
  const t = useTranslations("dashboard.models.speechPanel")
  const client = useTTSClient(model?.modelName ?? null)
  const [customVoices, setCustomVoices] = React.useState<CustomVoiceOption[]>([])
  const [text, setText] = React.useState<string>("")
  const [voice, setVoice] = React.useState<string>("")
  const [manualVoiceId, setManualVoiceId] = React.useState<string>("")
  const [speed, setSpeed] = React.useState<string>("")
  const [volume, setVolume] = React.useState<string>("")
  const [pitch, setPitch] = React.useState<string>("")
  const [emotion, setEmotion] = React.useState<string>("")
  const [withTimestamps, setWithTimestamps] = React.useState(false)
  const [result, setResult] = React.useState<TTSResult | null>(null)
  const [alignment, setAlignment] = React.useState<Alignment | null>(null)
  const [currentMs, setCurrentMs] = React.useState(0)
  const [audioUrl, setAudioUrl] = React.useState<string | null>(null)
  const [isLoading, setIsLoading] = React.useState(false)
  const [error, setError] = React.useState<Error | null>(null)
  const audioRef = React.useRef<HTMLAudioElement>(null)

  const supportsSubtitle = model?.supportsSubtitle === true

  React.useEffect(() => {
    if (!titleId) {
      setCustomVoices([])
      return
    }
    let cancelled = false
    fetch(`/api/tts/voices?titleId=${encodeURIComponent(titleId)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.voices)) {
          setCustomVoices(
            data.voices.map((item: CustomVoiceOption) => ({
              id: item.id,
              voice_id: item.voice_id,
              name: item.name,
              is_linked: item.is_linked === true,
              default_settings: item.default_settings ?? null,
            })),
          )
        }
      })
      .catch(() => {
        if (!cancelled) setCustomVoices([])
      })
    return () => {
      cancelled = true
    }
  }, [titleId])

  React.useEffect(() => {
    if (manualVoiceId.trim()) return
    const selected = voice
      ? customVoices.find((item) => item.voice_id === voice)
      : null
    if (!selected) {
      setSpeed("")
      setVolume("")
      setPitch("")
      setEmotion("")
      return
    }
    const defaults = selected.default_settings ?? {}
    setSpeed(
      typeof defaults.speed === "number" && Number.isFinite(defaults.speed)
        ? String(defaults.speed)
        : "",
    )
    setVolume(
      typeof defaults.volume === "number" && Number.isFinite(defaults.volume)
        ? String(defaults.volume)
        : "",
    )
    setPitch(
      typeof defaults.pitch === "number" && Number.isFinite(defaults.pitch)
        ? String(defaults.pitch)
        : "",
    )
    setEmotion(typeof defaults.emotion === "string" ? defaults.emotion : "")
  }, [voice, manualVoiceId, customVoices])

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
    setAlignment(null)
    setCurrentMs(0)
    try {
      const speedNum = speed.trim() ? Number(speed) : undefined
      const volumeNum = volume.trim() ? Number(volume) : undefined
      const pitchNum = pitch.trim() ? Number(pitch) : undefined
      const selectedVoice = manualVoiceId.trim() || voice.trim()
      const voiceSettings = {
        ...(speedNum !== undefined && Number.isFinite(speedNum)
          ? { speed: speedNum }
          : {}),
        ...(volumeNum !== undefined && Number.isFinite(volumeNum)
          ? { volume: volumeNum }
          : {}),
        ...(pitchNum !== undefined && Number.isFinite(pitchNum)
          ? { pitch: pitchNum }
          : {}),
        ...(emotion.trim() ? { emotion: emotion.trim() } : {}),
      }
      const config = {
        text: text.trim(),
        voice: selectedVoice || undefined,
        voiceSettings:
          Object.keys(voiceSettings).length > 0 ? voiceSettings : undefined,
      }

      let res: TTSResult
      if (withTimestamps && supportsSubtitle) {
        const ts = await client.synthesizeWithTimestamps({
          ...config,
          granularity: "word",
        })
        res = ts
        setAlignment(ts.alignment ?? null)
      } else {
        res = await client.synthesize(config)
      }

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
  }, [
    client,
    text,
    voice,
    manualVoiceId,
    speed,
    volume,
    pitch,
    emotion,
    withTimestamps,
    supportsSubtitle,
    isLoading,
  ])

  // Active word index from the audio clock (karaoke highlight).
  const activeIndex = React.useMemo(() => {
    if (!alignment?.items?.length) return -1
    return alignment.items.findIndex(
      (it) => currentMs >= it.startMs && currentMs < it.endMs,
    )
  }, [alignment, currentMs])

  if (!model) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
        {t("emptyModel")}
      </div>
    )
  }

  const overLimit = text.length > MAX_CHARS
  const hasManualVoiceId = manualVoiceId.trim().length > 0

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
            <Label className="mb-1 block text-[12px]">{t("textLabel")}</Label>
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t("textPlaceholder")}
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
              {t("voiceLabel")}{" "}
              <span className="text-muted-foreground">{t("voiceHint")}</span>
            </Label>
            <select
              value={voice}
              onChange={(e) => setVoice(e.target.value)}
              disabled={hasManualVoiceId}
              className={`h-8 w-full rounded-md border bg-background px-2 text-[12px] ${
                hasManualVoiceId ? "cursor-not-allowed opacity-60" : ""
              }`}
            >
              <option value="">{t("defaultVoiceOption")}</option>
              {customVoices.length > 0 && (
                <optgroup label={t("customVoiceGroup")}>
                  {customVoices.map((item) => (
                    <option key={item.id} value={item.voice_id}>
                      {customVoiceLabel(item, t)}
                    </option>
                  ))}
                </optgroup>
              )}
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
            {hasManualVoiceId && (
              <p className="mt-1 text-[10px] text-muted-foreground">
                {t("manualVoiceActiveNote")}
              </p>
            )}
          </div>

          <div>
            <Label className="mb-1 block text-[12px]">
              {t("manualVoiceLabel")}
            </Label>
            <Input
              value={manualVoiceId}
              onChange={(e) => setManualVoiceId(e.target.value)}
              placeholder={t("manualVoicePlaceholder")}
              className="h-8 text-[12px]"
            />
            <p className="mt-1 text-[10px] text-muted-foreground">
              {t("manualVoiceHelp")}
            </p>
          </div>

          <div>
            <Label className="mb-1 block text-[12px]">
              {t("speedLabel")}{" "}
              <span className="text-muted-foreground">{t("speedHint")}</span>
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

          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="mb-1 block text-[12px]">{t("volumeLabel")}</Label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={volume}
                onChange={(e) => setVolume(e.target.value)}
                placeholder="1.0"
                className="h-8 w-full rounded-md border bg-background px-2 text-[12px]"
              />
            </div>
            <div>
              <Label className="mb-1 block text-[12px]">{t("pitchLabel")}</Label>
              <input
                type="number"
                step="1"
                min="-12"
                max="12"
                value={pitch}
                onChange={(e) => setPitch(e.target.value)}
                placeholder="0"
                className="h-8 w-full rounded-md border bg-background px-2 text-[12px]"
              />
            </div>
          </div>

          <div>
            <Label className="mb-1 block text-[12px]">{t("emotionLabel")}</Label>
            <Input
              value={emotion}
              onChange={(e) => setEmotion(e.target.value)}
              placeholder={t("emotionPlaceholder")}
              className="h-8 text-[12px]"
            />
          </div>

          {supportsSubtitle && (
            <label className="flex cursor-pointer items-center gap-2 text-[12px]">
              <input
                type="checkbox"
                checked={withTimestamps}
                onChange={(e) => setWithTimestamps(e.target.checked)}
                className="h-3.5 w-3.5"
              />
              <Captions className="h-3.5 w-3.5 text-muted-foreground" />
              {t("returnSubtitleTimestamps")}
            </label>
          )}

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
            {t("synthesize")}
          </Button>

          {error && (
            <div className="rounded-md border border-destructive bg-destructive/10 p-2 text-[11px] text-destructive">
              {error.message}
            </div>
          )}
        </div>

        {/* Right: result */}
        <div className="flex min-h-0 flex-1 flex-col p-4">
          {result && audioUrl ? (
            <>
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[11px] text-muted-foreground">
                  <span className="mr-3">
                    {t("billedCharacters", { count: result.usageCharacters })}
                  </span>
                  {result.audioLengthMs !== undefined && (
                    <span>
                      {t("duration", {
                        seconds: (result.audioLengthMs / 1000).toFixed(1),
                      })}
                    </span>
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
                  {t("download")}
                </a>
              </div>

              <audio
                ref={audioRef}
                src={audioUrl}
                controls
                className="w-full"
                onTimeUpdate={(e) =>
                  setCurrentMs(e.currentTarget.currentTime * 1000)
                }
              />

              {alignment?.items?.length ? (
                <div className="mt-4 min-h-0 flex-1 overflow-y-auto rounded-md border p-3 text-[13px] leading-7">
                  {alignment.items.map((it, i) => (
                    <span
                      key={i}
                      onClick={() => {
                        if (audioRef.current) {
                          audioRef.current.currentTime = it.startMs / 1000
                          void audioRef.current.play().catch(() => {})
                        }
                      }}
                      className={`cursor-pointer rounded px-0.5 transition-colors ${
                        i === activeIndex
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted"
                      }`}
                      title={`${(it.startMs / 1000).toFixed(2)}s – ${(it.endMs / 1000).toFixed(2)}s`}
                    >
                      {it.text}
                    </span>
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <div className="flex h-full items-center justify-center text-center text-[12px] text-muted-foreground">
              {isLoading ? t("synthesizing") : t("resultPlaceholder")}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
