"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { Image as ImageIcon, Sparkles } from "lucide-react"
import { Button, Input, ScrollArea, Textarea } from "@playkit/ui"
import type { ModelRow } from "../_types"

interface Props {
  model: ModelRow | null
}

/**
 * AI Studio image panel.
 *
 * Image generation runs server-side through the same provider templates but via
 * a dedicated `/api/ai/image` endpoint (not yet wired) — for now we render
 * the full UX scaffold and require the user to "Apply to Build" then run from
 * their actual Build session for generation.  The scaffold is fully responsive
 * and exercises the templates list.
 */
export function ImagePanel({ model }: Props) {
  const t = useTranslations("dashboard.aiStudio.image")
  const [prompt, setPrompt] = React.useState("")
  const [size, setSize] = React.useState("1024x1024")
  const [results, setResults] = React.useState<string[]>([])

  const disabled = !model

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 items-center border-b px-3 text-[12px] font-medium">
        {model ? model.modelName : t("noModelHeader")}
      </div>
      <ScrollArea className="flex-1">
        <div className="p-4">
          {results.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-[12px] text-muted-foreground">
              <ImageIcon className="h-6 w-6" />
              <div>{t("empty")}</div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {results.map((src, i) => (
                <div
                  key={i}
                  className="aspect-square overflow-hidden rounded-md border bg-muted"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </div>
              ))}
            </div>
          )}
        </div>
      </ScrollArea>
      <div className="border-t p-3">
        <Textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t("promptPlaceholder")}
          className="min-h-[60px] resize-none text-[13px]"
        />
        <div className="mt-2 flex items-center gap-2">
          <Input
            value={size}
            onChange={(e) => setSize(e.target.value)}
            placeholder="1024x1024"
            className="h-8 max-w-[120px] text-[12px]"
          />
          <Button
            className="ml-auto h-8 gap-1"
            size="sm"
            disabled={disabled || !prompt.trim()}
            onClick={() => {
              toast(t("wipHint"))
            }}
          >
            <Sparkles className="h-3 w-3" />
            {t("generate")}
          </Button>
        </div>
        {disabled && <p className="mt-1 text-[10px] text-muted-foreground">{t("noModelHint")}</p>}
        <p className="mt-1 text-[10px] text-muted-foreground">{t("wipHint")}</p>
      </div>
    </div>
  )
}
