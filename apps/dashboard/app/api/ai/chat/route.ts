// AI Studio — server-side streaming chat endpoint.
//
// This route is *internal* to the AI Studio playground.  Unlike /ai/[gameId]/v2
// (which goes through developer tokens + billing gateway), this endpoint runs
// on the dashboard's own session and calls provider SDKs directly.  Billing is
// NOT charged for playground runs; usage is logged via the audit trail only.
//
// The endpoint accepts an OpenAI-style `messages` payload plus a `modelName`,
// resolves the platform template server-side (decrypting the API key), and
// streams back a UI-message stream compatible with @ai-sdk/react's useChat.

import { NextRequest, NextResponse } from "next/server"
import { streamText, type LanguageModel } from "ai"
import { createOpenAI } from "@ai-sdk/openai"
import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { createGateway, gateway } from "ai"
import { requireRole } from "@playkit/auth/server"
import {
  resolvePlatformTemplateApiKey,
  getActiveTemplateByModel,
  type PlatformModelTemplate,
} from "@playkit/db"
import { RunChatInputSchema } from "@/app/(dashboard)/ai/_schemas"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function buildModel(template: PlatformModelTemplate, apiKey: string): LanguageModel {
  switch (template.provider) {
    case "openai": {
      const openai = createOpenAI({ apiKey, baseURL: template.base_url || undefined })
      return openai(template.corresponding_model_name)
    }
    case "google": {
      const google = createGoogleGenerativeAI({ apiKey })
      return google(template.corresponding_model_name)
    }
    case "gateway": {
      const gw = process.env.VERCEL
        ? gateway
        : createGateway({ apiKey: apiKey || process.env.AI_GATEWAY_API_KEY || "" })
      return gw(template.corresponding_model_name)
    }
    default: {
      if (!template.base_url) {
        throw new Error(`Provider '${template.provider}' requires base_url`)
      }
      // Use the official @ai-sdk/openai adapter pointed at a custom baseURL.
      // This unlocks audio/PDF file parts. Must call .chat(modelId) — bare
      // openai(modelId) routes to OpenAI's Responses API which third-party
      // gateways do not implement.
      const openai = createOpenAI({
        apiKey,
        baseURL: template.base_url,
        name: template.provider,
      })
      return openai.chat(template.corresponding_model_name)
    }
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  let parsedBody: unknown
  try {
    parsedBody = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  // `useChat` posts {messages: UIMessage[], ...}.  For AI Studio we forward
  // `messages` directly plus any extra body fields we sent (modelName, etc).
  const body = parsedBody as {
    modelName?: string
    messages?: unknown
    temperature?: number
    maxTokens?: number
    systemPrompt?: string
    stream?: boolean
  }

  // Coerce UIMessage[] (from useChat) into the {role, content} shape validated
  // by our schema.  useChat v3 sends messages with `parts: [{type:'text', text}]`.
  const normalisedMessages = Array.isArray(body.messages)
    ? (body.messages as Array<Record<string, unknown>>).map((m) => {
        const role = (m.role as string) === "assistant" ? "assistant" : (m.role as string) === "system" ? "system" : "user"
        let content = ""
        if (typeof m.content === "string") content = m.content
        else if (Array.isArray(m.parts)) {
          content = (m.parts as Array<Record<string, unknown>>)
            .map((p) => (typeof p.text === "string" ? (p.text as string) : ""))
            .join("")
        }
        return { role, content }
      })
    : []

  const parsed = RunChatInputSchema.safeParse({
    modelName: body.modelName,
    messages: normalisedMessages,
    temperature: body.temperature,
    maxTokens: body.maxTokens,
    systemPrompt: body.systemPrompt,
    stream: body.stream ?? true,
  })
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", issues: parsed.error.issues },
      { status: 400 },
    )
  }
  const data = parsed.data

  // Resolve template + decrypt key.
  const template = await getActiveTemplateByModel(data.modelName)
  if (!template) {
    return NextResponse.json({ error: `Model '${data.modelName}' unavailable` }, { status: 404 })
  }
  if (!template.is_active || template.model_type !== "text") {
    return NextResponse.json({ error: "Model is not a text/chat model" }, { status: 400 })
  }

  let apiKey: string
  try {
    apiKey = await resolvePlatformTemplateApiKey(template)
  } catch (err) {
    console.error("[STUDIO_AI] key resolve failed", err)
    return NextResponse.json({ error: "Provider misconfigured" }, { status: 500 })
  }

  const systemMessage = data.systemPrompt?.trim()
  const messages = [
    ...(systemMessage
      ? [{ role: "system" as const, content: systemMessage }]
      : []),
    ...data.messages.map((m) => ({ role: m.role, content: m.content })),
  ]

  try {
    const model = buildModel(template, apiKey)
    const result = streamText({
      model,
      messages,
      temperature: data.temperature,
      // `ai` v6 uses `maxOutputTokens` across providers.
      maxOutputTokens: data.maxTokens,
    })
    return result.toUIMessageStreamResponse()
  } catch (err) {
    console.error("[STUDIO_AI] streamText failed", err)
    const message = err instanceof Error ? err.message : "Stream failed"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
