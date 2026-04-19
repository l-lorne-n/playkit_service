"use client"

import * as React from "react"
import { toast } from "sonner"
import { Copy } from "lucide-react"
import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import { useTranslations } from "next-intl"

interface Props {
  modelName: string
  temperature: number
  systemPrompt: string
  sampleUserMessage: string
  currentChannelId: string | null
}

export function CodeSnippets({ modelName, temperature, systemPrompt, sampleUserMessage, currentChannelId }: Props) {
  const t = useTranslations("dashboard.aiStudio.code")
  const channelIdSlug = currentChannelId ?? "<BUILD_ID>"

  const curl = `curl https://api.playkit.dev/ai/${channelIdSlug}/v2/chat \\
  -H "Authorization: Bearer $DEV_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${modelName}",
    "temperature": ${temperature},
    ${systemPrompt ? `"system": ${JSON.stringify(systemPrompt)},\n    ` : ""}"messages": [
      { "role": "user", "content": ${JSON.stringify(sampleUserMessage || "Hello")} }
    ]
  }'`

  const ts = `import { PlayKit } from "@playkit/sdk"

const client = new PlayKit({ apiKey: process.env.PLAYKIT_TOKEN! })
const response = await client.chat.completions.create({
  model: "${modelName}",
  temperature: ${temperature},
  ${systemPrompt ? `system: ${JSON.stringify(systemPrompt)},\n  ` : ""}messages: [
    { role: "user", content: ${JSON.stringify(sampleUserMessage || "Hello")} },
  ],
})`

  const py = `import os
from playkit import PlayKit

client = PlayKit(api_key=os.environ["PLAYKIT_TOKEN"])
response = client.chat.completions.create(
    model="${modelName}",
    temperature=${temperature},
    ${systemPrompt ? `system=${JSON.stringify(systemPrompt)},\n    ` : ""}messages=[
        {"role": "user", "content": ${JSON.stringify(sampleUserMessage || "Hello")}},
    ],
)`

  const copy = (text: string) => {
    navigator.clipboard.writeText(text).then(
      () => toast.success(t("copied")),
      () => toast.error(t("copyFailed")),
    )
  }

  return (
    <Tabs defaultValue="curl" className="w-full">
      <TabsList className="h-7 w-full justify-start">
        <TabsTrigger value="curl" className="h-6 px-2 text-[11px]">
          cURL
        </TabsTrigger>
        <TabsTrigger value="ts" className="h-6 px-2 text-[11px]">
          TypeScript
        </TabsTrigger>
        <TabsTrigger value="py" className="h-6 px-2 text-[11px]">
          Python
        </TabsTrigger>
      </TabsList>
      {[
        { key: "curl", value: curl },
        { key: "ts", value: ts },
        { key: "py", value: py },
      ].map(({ key, value }) => (
        <TabsContent key={key} value={key} className="mt-2">
          <div className="relative">
            <pre className="max-h-56 overflow-auto rounded-md border bg-muted/50 p-2 font-mono text-[10px] leading-relaxed tabular-nums">
              {value}
            </pre>
            <Button
              size="icon"
              variant="ghost"
              className="absolute right-1 top-1 h-6 w-6"
              onClick={() => copy(value)}
            >
              <Copy className="h-3 w-3" />
            </Button>
          </div>
        </TabsContent>
      ))}
    </Tabs>
  )
}
