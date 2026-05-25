import { generateText } from "ai"
import { createChatModel, createImageModel, createTranscriptionModel } from "../../ai/providers"
import { getActiveTemplateByModel } from "@playkit/db"
import { calculateBillingUsd } from "../../billing-utils"

/**
 * Stage 5: template metadata comes from the catalog via routing-table.
 * `getActiveTemplateByModel` returns the runtime-projected shape with
 * billing fields, base_url, and a pre-decrypted (or pool-deferred) api_key.
 */
async function getModelTemplate(modelName: string) {
  const template = await getActiveTemplateByModel(modelName)
  if (!template) {
    throw new Error(`Model "${modelName}" not found or not enabled`)
  }
  if (!template.billing_enabled) {
    throw new Error(`Model "${modelName}" billing disabled`)
  }
  return template
}

export async function executeAiChat(config: {
  model: string
  systemPrompt?: string
  userMessage: string
  temperature?: number
  maxTokens?: number
  outputFormat?: 'text' | 'json'
}): Promise<Record<string, unknown>> {
  const template = await getModelTemplate(config.model)
  if (!template.api_key) {
    throw new Error(`Model "${config.model}" has no API key configured`)
  }
  const apiKey = template.api_key
  const model = createChatModel(template as any, apiKey)

  if (model instanceof Response) {
    throw new Error(`Failed to create model: region blocked or configuration error`)
  }

  const messages: Array<{ role: 'system' | 'user'; content: string }> = []
  if (config.systemPrompt) {
    messages.push({ role: 'system', content: config.systemPrompt })
  }
  messages.push({ role: 'user', content: config.userMessage })

  const result = await generateText({
    model,
    messages,
    temperature: config.temperature ?? 0.7,
    maxOutputTokens: config.maxTokens,
  })

  const promptTokens = result.usage?.inputTokens ?? 0
  const completionTokens = result.usage?.outputTokens ?? 0

  const billingResult = calculateBillingUsd({
    inputCostUsdPerMtok: Number(template.input_cost_usd_per_mtok ?? 0),
    outputCostUsdPerMtok: Number(template.output_cost_usd_per_mtok ?? 0),
    usdCostPerCall: Number(template.usd_cost_per_call ?? 0),
    billingMode: (template.billing_mode as "token" | "call" | "hybrid") || "token",
    billingEnabled: template.billing_enabled ?? false,
    discountRate: 1,
    promptTokens,
    completionTokens,
  })

  let json: unknown = null
  if (config.outputFormat === 'json') {
    try {
      json = JSON.parse(result.text)
    } catch {
      // If JSON parsing fails, leave as null
    }
  }

  return {
    text: result.text,
    json,
    costUsd: billingResult.totalCostUsd,
  }
}

export async function executeAiImage(config: {
  model: string
  prompt: string
  size?: string
}): Promise<Record<string, unknown>> {
  const template = await getModelTemplate(config.model)
  if (!template.api_key) {
    throw new Error(`Model "${config.model}" has no API key configured`)
  }
  const apiKey = template.api_key
  const model = createImageModel(template as any, apiKey)

  if (model instanceof Response) {
    throw new Error(`Failed to create image model`)
  }

  const result = await (model as any).doGenerate({
    prompt: config.prompt,
    n: 1,
    size: config.size ?? '1024x1024',
  })

  const costUsd = Number(template.usd_cost_per_call ?? 0)

  return {
    url: result?.images?.[0]?.url ?? '',
    costUsd,
  }
}

export async function executeAi3d(config: {
  model: string
  prompt: string
}): Promise<Record<string, unknown>> {
  // 3D generation is similar to image but with different model types
  const template = await getModelTemplate(config.model)
  const costUsd = Number(template.usd_cost_per_call ?? 0)

  // TODO: Implement 3D generation based on specific provider APIs
  return {
    url: '',
    costUsd,
  }
}

export async function executeAiTranscribe(config: {
  model: string
  audio: Buffer | ArrayBuffer | Blob
  language?: string
}): Promise<Record<string, unknown>> {
  const template = await getModelTemplate(config.model)
  if (!template.api_key) {
    throw new Error(`Model "${config.model}" has no API key configured`)
  }
  const apiKey = template.api_key
  const model = createTranscriptionModel(template as any, apiKey)

  if (model instanceof Response) {
    throw new Error(`Failed to create transcription model`)
  }

  // TODO: Call transcription API with audio data
  const costUsd = Number(template.usd_cost_per_call ?? 0)

  return {
    text: '',
    costUsd,
  }
}
