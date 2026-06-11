"use client"

import * as React from "react"
import {
  AudioWaveform,
  Copy,
  Loader2,
  Play,
  RefreshCw,
  Save,
  Trash2,
  Volume2,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { Badge, Button, Input, Label, Textarea } from "@playkit/ui"

type VoiceDefaultSettings = {
  speed?: number
  volume?: number
  pitch?: number
  emotion?: string
}

type VoiceRecord = {
  id: string
  voice_id: string
  name: string
  description: string | null
  design_prompt: string | null
  base_model: string
  default_settings: VoiceDefaultSettings | null
  preview_text: string | null
  has_preview_audio: boolean
  preview_audio_format: string | null
  created_at: string
  link_id?: string | null
  is_linked?: boolean
  linked_at?: string | null
}

type DesignedVoice = {
  voice_id: string
  trial_audio_hex: string
  trial_audio_base64: string | null
  trial_audio_format: string
  preview_text: string
  estimated_cost_usd: number
  billing?: {
    charged: boolean
    totalCostUsd: number
    error?: string
  }
}

interface Props {
  titleId: string | null
}

const PREVIEW_LIMIT = 500
const OLD_DEFAULT_PREVIEW =
  "Welcome to PlayKit. This is a short preview for a custom game character voice."

async function readJson<T>(res: Response, fallbackMessage: string): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: unknown }
  if (!res.ok) {
    throw new Error(
      typeof data?.error === "string" ? data.error : fallbackMessage,
    )
  }
  return data as T
}

function audioSrc(base64: string | null | undefined, format?: string | null) {
  if (!base64) return null
  const type = format === "wav" ? "audio/wav" : "audio/mpeg"
  return `data:${type};base64,${base64}`
}

function estimateDesignCost(chars: number) {
  return (chars / 10_000) * 2
}

function optionalNumber(value: string): number | undefined {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : undefined
}

function numberField(value: unknown): string {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : ""
}

function normalizeDefaultSettings(
  value: VoiceDefaultSettings | null | undefined,
): VoiceDefaultSettings {
  if (!value || typeof value !== "object") return {}
  return {
    speed: typeof value.speed === "number" ? value.speed : undefined,
    volume: typeof value.volume === "number" ? value.volume : undefined,
    pitch: typeof value.pitch === "number" ? value.pitch : undefined,
    emotion: typeof value.emotion === "string" ? value.emotion : undefined,
  }
}

function buildDefaultSettings(
  speed: string,
  volume: string,
  pitch: string,
  emotion: string,
): VoiceDefaultSettings | null {
  const settings: VoiceDefaultSettings = {}
  const speedValue = optionalNumber(speed)
  const volumeValue = optionalNumber(volume)
  const pitchValue = optionalNumber(pitch)
  const emotionValue = emotion.trim()

  if (speedValue !== undefined) settings.speed = speedValue
  if (volumeValue !== undefined) settings.volume = volumeValue
  if (pitchValue !== undefined) settings.pitch = pitchValue
  if (emotionValue) settings.emotion = emotionValue

  return Object.keys(settings).length > 0 ? settings : null
}

export function TtsVoicesTab({ titleId }: Props) {
  const t = useTranslations("dashboard.shell.models.ttsVoices")
  const [voices, setVoices] = React.useState<VoiceRecord[]>([])
  const [isLoading, setIsLoading] = React.useState(false)
  const [isDesigning, setIsDesigning] = React.useState(false)
  const [isSaving, setIsSaving] = React.useState(false)
  const [isAddingExisting, setIsAddingExisting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [existingVoiceId, setExistingVoiceId] = React.useState("")
  const [prompt, setPrompt] = React.useState("")
  const [previewText, setPreviewText] = React.useState("")
  const [name, setName] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [defaultSpeed, setDefaultSpeed] = React.useState("")
  const [defaultVolume, setDefaultVolume] = React.useState("")
  const [defaultPitch, setDefaultPitch] = React.useState("")
  const [defaultEmotion, setDefaultEmotion] = React.useState("")
  const [designed, setDesigned] = React.useState<DesignedVoice | null>(null)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [editName, setEditName] = React.useState("")
  const [editDescription, setEditDescription] = React.useState("")
  const [editDefaultSpeed, setEditDefaultSpeed] = React.useState("")
  const [editDefaultVolume, setEditDefaultVolume] = React.useState("")
  const [editDefaultPitch, setEditDefaultPitch] = React.useState("")
  const [editDefaultEmotion, setEditDefaultEmotion] = React.useState("")
  const previousDefaultPreview = React.useRef<string | null>(null)

  const defaultPreview = t("defaultPreviewText")
  const promptExamples = React.useMemo(
    () => [
      t("promptExampleSuspense"),
      t("promptExampleGuide"),
      t("promptExampleElder"),
    ],
    [t],
  )

  React.useEffect(() => {
    setPreviewText((current) => {
      const previous = previousDefaultPreview.current
      previousDefaultPreview.current = defaultPreview
      if (!current || current === OLD_DEFAULT_PREVIEW || current === previous) {
        return defaultPreview
      }
      return current
    })
  }, [defaultPreview])

  const requestFailed = React.useCallback(
    (res: Response) => t("requestFailed", { status: res.status }),
    [t],
  )

  const loadVoices = React.useCallback(async () => {
    if (!titleId) return
    setIsLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/tts/voices?titleId=${encodeURIComponent(titleId)}`)
      const data = await readJson<{ voices: VoiceRecord[] }>(
        res,
        requestFailed(res),
      )
      setVoices(data.voices)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsLoading(false)
    }
  }, [titleId, requestFailed])

  React.useEffect(() => {
    void loadVoices()
  }, [loadVoices])

  const overPreviewLimit = previewText.length > PREVIEW_LIMIT
  const designCost = estimateDesignCost(previewText.length)

  const onDesign = React.useCallback(async () => {
    if (!titleId || !prompt.trim() || !previewText.trim() || overPreviewLimit) {
      return
    }
    setIsDesigning(true)
    setError(null)
    try {
      const res = await fetch("/api/tts/voices/design", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titleId,
          prompt: prompt.trim(),
          preview_text: previewText.trim(),
        }),
      })
      const data = await readJson<DesignedVoice>(res, requestFailed(res))
      setDesigned(data)
      if (!name.trim()) setName(t("defaultName"))
    } catch (err) {
      setDesigned(null)
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsDesigning(false)
    }
  }, [titleId, prompt, previewText, overPreviewLimit, name, requestFailed, t])

  const onSave = React.useCallback(async () => {
    if (!titleId || !designed || !name.trim()) return
    setIsSaving(true)
    setError(null)
    try {
      const res = await fetch("/api/tts/voices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titleId,
          voice_id: designed.voice_id,
          name: name.trim(),
          description: description.trim() || null,
          design_prompt: prompt.trim() || null,
          base_model: "minimax-speech-2.8-turbo",
          default_settings: buildDefaultSettings(
            defaultSpeed,
            defaultVolume,
            defaultPitch,
            defaultEmotion,
          ),
          preview_text: designed.preview_text,
          preview_audio_hex: designed.trial_audio_hex,
          preview_audio_format: designed.trial_audio_format,
        }),
      })
      await readJson<{ voice: VoiceRecord }>(res, requestFailed(res))
      setDesigned(null)
      setName("")
      setDescription("")
      setDefaultSpeed("")
      setDefaultVolume("")
      setDefaultPitch("")
      setDefaultEmotion("")
      await loadVoices()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSaving(false)
    }
  }, [
    titleId,
    designed,
    name,
    description,
    prompt,
    defaultSpeed,
    defaultVolume,
    defaultPitch,
    defaultEmotion,
    loadVoices,
    requestFailed,
  ])

  const onAddExisting = React.useCallback(async () => {
    if (!titleId || !existingVoiceId.trim()) return
    setIsAddingExisting(true)
    setError(null)
    try {
      const res = await fetch("/api/tts/voices/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titleId,
          voice_id: existingVoiceId.trim(),
        }),
      })
      await readJson<{ voice: VoiceRecord }>(res, requestFailed(res))
      setExistingVoiceId("")
      await loadVoices()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsAddingExisting(false)
    }
  }, [titleId, existingVoiceId, loadVoices, requestFailed])

  const onDelete = React.useCallback(
    async (voice: VoiceRecord) => {
      const linked = Boolean(voice.is_linked && voice.link_id)
      const message = linked
        ? t("removeConfirm", { name: voice.name })
        : t("deleteConfirm", { name: voice.name })
      if (!window.confirm(message)) return
      setError(null)
      try {
        const endpoint = linked
          ? `/api/tts/voices/links/${encodeURIComponent(voice.link_id ?? "")}`
          : `/api/tts/voices/${encodeURIComponent(voice.id)}`
        const res = await fetch(endpoint, { method: "DELETE" })
        await readJson<{ success: boolean }>(res, requestFailed(res))
        await loadVoices()
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [loadVoices, requestFailed, t],
  )

  const onStartEdit = React.useCallback((voice: VoiceRecord) => {
    const defaults = normalizeDefaultSettings(voice.default_settings)
    setEditingId(voice.id)
    setEditName(voice.name)
    setEditDescription(voice.description ?? "")
    setEditDefaultSpeed(numberField(defaults.speed))
    setEditDefaultVolume(numberField(defaults.volume))
    setEditDefaultPitch(numberField(defaults.pitch))
    setEditDefaultEmotion(defaults.emotion ?? "")
  }, [])

  const onSaveEdit = React.useCallback(
    async (voice: VoiceRecord) => {
      if (!editName.trim()) return
      setError(null)
      try {
        const res = await fetch(`/api/tts/voices/${encodeURIComponent(voice.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: editName.trim(),
            description: editDescription.trim() || null,
            default_settings: buildDefaultSettings(
              editDefaultSpeed,
              editDefaultVolume,
              editDefaultPitch,
              editDefaultEmotion,
            ),
          }),
        })
        await readJson<{ voice: VoiceRecord }>(res, requestFailed(res))
        setEditingId(null)
        await loadVoices()
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [
      editName,
      editDescription,
      editDefaultSpeed,
      editDefaultVolume,
      editDefaultPitch,
      editDefaultEmotion,
      loadVoices,
      requestFailed,
    ],
  )

  if (!titleId) {
    return (
      <div className="flex min-h-[420px] items-center justify-center rounded-lg border bg-card p-8 text-center">
        <div className="max-w-sm">
          <AudioWaveform className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <h2 className="text-sm font-semibold">{t("selectTitleTitle")}</h2>
          <p className="mt-2 text-[12px] text-muted-foreground">
            {t("selectTitleBody")}
          </p>
        </div>
      </div>
    )
  }

  const previewAudio = audioSrc(
    designed?.trial_audio_base64,
    designed?.trial_audio_format,
  )

  return (
    <div className="flex h-[calc(100dvh_-_var(--header-height)_-_6rem)] lg:h-[calc(100dvh_-_var(--header-height)_-_2.5rem)] min-h-[560px] overflow-hidden rounded-lg border bg-card">
      <div className="flex w-full flex-col lg:flex-row">
        <section className="flex min-h-0 flex-1 flex-col border-b lg:border-b-0 lg:border-r">
          <div className="flex h-12 shrink-0 items-center justify-between border-b px-4">
            <div className="flex items-center gap-2">
              <AudioWaveform className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-semibold">{t("title")}</span>
              <Badge variant="outline">{voices.length}</Badge>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 gap-1 text-[12px]"
              onClick={() => void loadVoices()}
              disabled={isLoading}
            >
              {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {t("refresh")}
            </Button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {isLoading ? (
              <div className="flex h-40 items-center justify-center text-[12px] text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t("loading")}
              </div>
            ) : voices.length === 0 ? (
              <div className="flex h-40 items-center justify-center rounded-md border border-dashed text-center text-[12px] text-muted-foreground">
                {t("empty")}
              </div>
            ) : (
              <div className="grid gap-3">
                {voices.map((voice) => {
                  const src = voice.has_preview_audio
                    ? `/api/tts/voices/${encodeURIComponent(voice.id)}/audio?titleId=${encodeURIComponent(titleId)}`
                    : null
                  const isEditing = editingId === voice.id
                  const isLinked = Boolean(voice.is_linked)
                  return (
                    <div
                      key={voice.id}
                      className="rounded-md border bg-background p-3"
                    >
                      {isEditing ? (
                        <div className="space-y-2">
                          <Input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="h-8 text-[12px]"
                          />
                          <Textarea
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            className="min-h-16 text-[12px]"
                          />
                          <DefaultSettingsFields
                            t={t}
                            speed={editDefaultSpeed}
                            volume={editDefaultVolume}
                            pitch={editDefaultPitch}
                            emotion={editDefaultEmotion}
                            onSpeed={setEditDefaultSpeed}
                            onVolume={setEditDefaultVolume}
                            onPitch={setEditDefaultPitch}
                            onEmotion={setEditDefaultEmotion}
                          />
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-8 text-[12px]"
                              onClick={() => setEditingId(null)}
                            >
                              {t("cancel")}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              className="h-8 gap-1 text-[12px]"
                              onClick={() => void onSaveEdit(voice)}
                              disabled={!editName.trim()}
                            >
                              <Save className="h-3.5 w-3.5" />
                              {t("save")}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <h3 className="truncate text-sm font-semibold">
                                  {voice.name}
                                </h3>
                                <Badge variant="secondary">{t("statusActive")}</Badge>
                                {isLinked && (
                                  <Badge variant="outline">{t("statusLinked")}</Badge>
                                )}
                              </div>
                              {voice.description && (
                                <p className="mt-1 line-clamp-2 text-[12px] text-muted-foreground">
                                  {voice.description}
                                </p>
                              )}
                              <p className="mt-2 break-all font-mono text-[11px] text-muted-foreground">
                                {voice.voice_id}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                title={t("copyVoiceId")}
                                onClick={() =>
                                  void navigator.clipboard?.writeText(voice.voice_id)
                                }
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                title={isLinked ? t("removeFromTitle") : t("delete")}
                                onClick={() => void onDelete(voice)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            {!isLinked && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 text-[12px]"
                                onClick={() => onStartEdit(voice)}
                              >
                                {t("edit")}
                              </Button>
                            )}
                            {src && (
                              <audio
                                src={src}
                                controls
                                preload="none"
                                className="h-8 max-w-full"
                              />
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        <section className="flex min-h-0 w-full flex-col lg:w-[420px]">
          <div className="flex h-12 shrink-0 items-center border-b px-4">
            <span className="text-sm font-semibold">{t("designTitle")}</span>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
            {error && (
              <div className="rounded-md border border-destructive bg-destructive/10 p-3 text-[12px] text-destructive">
                {error}
              </div>
            )}

            <div className="space-y-2 rounded-md border bg-background p-3">
              <Label className="text-[12px]">{t("addExistingTitle")}</Label>
              <Input
                value={existingVoiceId}
                onChange={(e) => setExistingVoiceId(e.target.value)}
                placeholder={t("addExistingPlaceholder")}
                className="h-9 text-[12px]"
              />
              <p className="text-[11px] text-muted-foreground">
                {t("addExistingHelp")}
              </p>
              <Button
                type="button"
                variant="outline"
                className="h-8 w-full gap-2 text-[12px]"
                onClick={() => void onAddExisting()}
                disabled={isAddingExisting || !existingVoiceId.trim()}
              >
                {isAddingExisting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {t("addExistingButton")}
              </Button>
            </div>

            <div className="space-y-2">
              <Label className="text-[12px]">{t("promptLabel")}</Label>
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={t("promptPlaceholder")}
                className="min-h-24 text-[12px]"
              />
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  {t("promptExamplesLabel")}
                </Label>
                <div className="grid gap-1">
                  {promptExamples.map((example) => (
                    <Button
                      key={example}
                      type="button"
                      variant="ghost"
                      className="h-auto justify-start whitespace-normal px-2 py-1 text-left text-[11px] leading-5"
                      onClick={() => setPrompt(example)}
                    >
                      {example}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Label className="text-[12px]">{t("previewTextLabel")}</Label>
                <span
                  className={`text-[11px] tabular-nums ${
                    overPreviewLimit
                      ? "text-destructive"
                      : "text-muted-foreground"
                  }`}
                >
                  {previewText.length}/{PREVIEW_LIMIT}
                </span>
              </div>
              <Textarea
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
                className="min-h-20 text-[12px]"
              />
              <p className="text-[11px] text-muted-foreground">
                {t("designCost", { cost: designCost.toFixed(4) })}
              </p>
            </div>

            <Button
              type="button"
              className="h-9 w-full gap-2 text-[12px]"
              onClick={() => void onDesign()}
              disabled={
                isDesigning ||
                !prompt.trim() ||
                !previewText.trim() ||
                overPreviewLimit
              }
            >
              {isDesigning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
              {t("generatePreview")}
            </Button>

            {designed && (
              <div className="space-y-3 rounded-md border bg-background p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold">{t("previewReady")}</p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      {designed.voice_id}
                    </p>
                  </div>
                  <Play className="h-4 w-4 shrink-0 text-muted-foreground" />
                </div>
                {previewAudio && <audio src={previewAudio} controls className="w-full" />}
                {designed.billing && !designed.billing.charged && (
                  <p className="text-[11px] text-destructive">
                    {t("billingWarning", {
                      message: designed.billing.error ?? t("notCharged"),
                    })}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2 border-t pt-4">
              <Label className="text-[12px]">{t("savedNameLabel")}</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("savedNamePlaceholder")}
                className="h-9 text-[12px]"
              />
              <Label className="text-[12px]">{t("descriptionLabel")}</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t("descriptionPlaceholder")}
                className="min-h-16 text-[12px]"
              />
              <DefaultSettingsFields
                t={t}
                speed={defaultSpeed}
                volume={defaultVolume}
                pitch={defaultPitch}
                emotion={defaultEmotion}
                onSpeed={setDefaultSpeed}
                onVolume={setDefaultVolume}
                onPitch={setDefaultPitch}
                onEmotion={setDefaultEmotion}
              />
            </div>

            <Button
              type="button"
              className="h-9 w-full gap-2 text-[12px]"
              onClick={() => void onSave()}
              disabled={isSaving || !designed || !name.trim()}
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {t("saveAndActivate")}
            </Button>
          </div>
        </section>
      </div>
    </div>
  )
}

function DefaultSettingsFields({
  t,
  speed,
  volume,
  pitch,
  emotion,
  onSpeed,
  onVolume,
  onPitch,
  onEmotion,
}: {
  t: ReturnType<typeof useTranslations<"dashboard.shell.models.ttsVoices">>
  speed: string
  volume: string
  pitch: string
  emotion: string
  onSpeed: (value: string) => void
  onVolume: (value: string) => void
  onPitch: (value: string) => void
  onEmotion: (value: string) => void
}) {
  return (
    <div className="space-y-2">
      <Label className="text-[12px]">{t("defaultSettingsTitle")}</Label>
      <div className="grid grid-cols-3 gap-2">
        <Input
          type="number"
          step="0.1"
          min="0.5"
          max="2"
          value={speed}
          onChange={(e) => onSpeed(e.target.value)}
          placeholder={t("speedPlaceholder")}
          aria-label={t("speedLabel")}
          className="h-8 text-[12px]"
        />
        <Input
          type="number"
          step="0.1"
          min="0"
          max="10"
          value={volume}
          onChange={(e) => onVolume(e.target.value)}
          placeholder={t("volumePlaceholder")}
          aria-label={t("volumeLabel")}
          className="h-8 text-[12px]"
        />
        <Input
          type="number"
          step="1"
          min="-12"
          max="12"
          value={pitch}
          onChange={(e) => onPitch(e.target.value)}
          placeholder={t("pitchPlaceholder")}
          aria-label={t("pitchLabel")}
          className="h-8 text-[12px]"
        />
      </div>
      <div className="grid grid-cols-3 gap-2 text-[10px] text-muted-foreground">
        <span>{t("speedLabel")}</span>
        <span>{t("volumeLabel")}</span>
        <span>{t("pitchLabel")}</span>
      </div>
      <Input
        value={emotion}
        onChange={(e) => onEmotion(e.target.value)}
        placeholder={t("emotionPlaceholder")}
        aria-label={t("emotionLabel")}
        className="h-8 text-[12px]"
      />
    </div>
  )
}
