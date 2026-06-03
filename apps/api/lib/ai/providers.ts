import { NextResponse } from "next/server"
import { gateway, createGateway } from "ai"
import { createOpenAI } from "@ai-sdk/openai"
import { createAnthropic } from "@ai-sdk/anthropic"
import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { createReplicate } from "@ai-sdk/replicate"
import { createDeepSeek } from "@ai-sdk/deepseek"
import { getProviderById } from "@playkit/db/model-catalog"
import type { PlatformModelTemplate, ChatModelResult, ImageModelResult, TranscriptionModelResult } from "./types"

/**
 * Forward-compat call options for SDK factory functions.
 *
 * `variantExtra` lets a future variant-resolver inject upstream-specific
 * parameters (e.g. ElevenLabs voice_id, fine-tune id) into the SDK call
 * without disturbing the existing signature. Always undefined today.
 */
export interface SdkCallOptions {
  variantExtra?: Record<string, unknown>
}

/**
 * Look up the catalog provider definition for a template and return its sdkType.
 * Throws if the template's provider id is not in the catalog (mis-seeded data).
 */
function getSdkType(template: PlatformModelTemplate): string {
  // Binding-level override (set when a provider platform serves multiple protocols).
  if (template.sdk_type) return template.sdk_type
  // Fallback: provider-level default (covers providers with a single fixed sdkType).
  const provider = getProviderById(template.provider)
  if (!provider) {
    throw new Error(
      `Unknown catalog provider '${template.provider}' for template '${template.model_name}' (id=${template.id})`,
    )
  }
  if (!provider.sdkType) {
    throw new Error(
      `No sdkType resolved for template '${template.model_name}' (provider='${template.provider}'): aggregator provider requires a binding-level sdkType override`,
    )
  }
  return provider.sdkType
}

/**
 * Creates a chat/text model from a platform template.
 *
 * Dispatches by catalog `sdkType` rather than the raw `template.provider`
 * string so adding a new OpenAI-compatible provider does not require touching
 * this switch — only a new entry in the catalog providers list.
 */
export function createChatModel(
  template: PlatformModelTemplate,
  decryptedApiKey: string,
  _options?: SdkCallOptions, // TODO(variant): merge variantExtra into SDK call when variants land
): ChatModelResult {
  const sdkType = getSdkType(template)

  switch (sdkType) {
    case "openai": {
      const openai = createOpenAI({
        apiKey: decryptedApiKey,
      })
      return openai(template.corresponding_model_name)
    }

    case "openai-compatible": {
      // Use the official @ai-sdk/openai adapter pointed at a custom baseURL.
      // This unlocks audio/PDF file parts (which @ai-sdk/openai-compatible rejects)
      // because the OpenAI adapter knows how to serialize {type:"file", mediaType:"audio/wav"}
      // into OpenAI's `input_audio` wire format.
      // IMPORTANT: must call .chat(modelId) — bare openai(modelId) routes to OpenAI's
      // Responses API, which third-party gateways do not implement.
      const openai = createOpenAI({
        apiKey: decryptedApiKey,
        baseURL: template.base_url,
        name: template.provider,
      })
      console.log("[AI] Using OpenAI adapter via base_url:", template.base_url)
      return openai.chat(template.corresponding_model_name)
    }

    case "anthropic": {
      // Native Anthropic `/v1/messages` protocol via @ai-sdk/anthropic. Carries
      // native extended-thinking (`providerOptions.anthropic.thinking`) that an
      // OpenAI-compatible shim can't. `apiKey` → `x-api-key`; baseURL gets
      // `/messages` appended. Empty base_url → official api.anthropic.com.
      const anthropic = createAnthropic({
        apiKey: decryptedApiKey,
        baseURL: template.base_url || undefined,
      })
      return anthropic(template.corresponding_model_name)
    }

    case "google": {
      // baseURL override lets an aggregator (e.g. Jiekou/Highway gemini endpoint)
      // serve the native Gemini protocol under its own key. Empty/undefined →
      // official generativelanguage.googleapis.com.
      const google = createGoogleGenerativeAI({
        apiKey: decryptedApiKey,
        baseURL: template.base_url || undefined,
      })
      return google(template.corresponding_model_name)
    }

    case "gateway": {
      // Gateway provider - model format: "creator/model-name" (e.g., "openai/gpt-5")
      const gw = process.env.VERCEL
        ? gateway // Automatic OIDC on Vercel
        : createGateway({
            apiKey: decryptedApiKey || process.env.AI_GATEWAY_API_KEY || "",
          })
      return gw(template.corresponding_model_name)
    }

    case "deepseek": {
      // Native DeepSeek adapter — unlocks `deepseek-reasoner` reasoning stream
      // parts, `providerOptions.deepseek.thinking` / `reasoningEffort`, and
      // cache-hit metrics via `providerMetadata.deepseek`.
      const ds = createDeepSeek({ apiKey: decryptedApiKey })
      return ds.chat(template.corresponding_model_name)
    }

    case "replicate":
    case "tripo":
      throw new Error(
        `createChatModel: sdkType '${sdkType}' does not support chat (provider=${template.provider})`,
      )

    default: {
      // Exhaustive-narrowing guard: if a new SdkType is added to the catalog
      // this branch will fail to compile until handled above.
      const _exhaustive: never = sdkType as never
      throw new Error(
        `createChatModel: unhandled sdkType '${String(_exhaustive)}' for provider '${template.provider}'`,
      )
    }
  }
}

/**
 * Creates an image model from a platform template.
 *
 * Dispatches by catalog `sdkType`. Note: GPT-4o-style "multimodal text models
 * that output images via chat" do NOT come through here — the image-core
 * handler checks `template.is_multimodal_text_model` and routes those through
 * `createChatModel` + `generateText({ files })` instead.
 */
export function createImageModel(
  template: PlatformModelTemplate,
  decryptedApiKey: string,
  _options?: SdkCallOptions, // TODO(variant): merge variantExtra into SDK call when variants land
): ImageModelResult {
  const sdkType = getSdkType(template)

  switch (sdkType) {
    case "openai": {
      const openai = createOpenAI({
        apiKey: decryptedApiKey,
        baseURL: template.base_url || undefined,
      })
      return openai.image(template.corresponding_model_name)
    }

    case "openai-compatible": {
      if (
        template.corresponding_model_name === "MID_JOURNEY" ||
        template.corresponding_model_name === "NIJI_JOURNEY"
      ) {
        throw new Error("midjourney model need implementations")
      }
      const openai = createOpenAI({
        apiKey: decryptedApiKey,
        baseURL: template.base_url || undefined,
      })
      return openai.image(template.corresponding_model_name)
    }

    case "google": {
      const google = createGoogleGenerativeAI({
        apiKey: decryptedApiKey,
        baseURL: template.base_url || undefined,
      })
      return google.image(template.corresponding_model_name)
    }

    case "gateway": {
      // Gateway image model - model format: "creator/model-name"
      const gw = process.env.VERCEL
        ? gateway
        : createGateway({
            apiKey: decryptedApiKey || process.env.AI_GATEWAY_API_KEY || "",
          })
      return gw.imageModel(template.corresponding_model_name)
    }

    case "replicate": {
      const replicate = createReplicate({
        apiToken: decryptedApiKey,
      })
      return replicate.image(template.corresponding_model_name)
    }

    case "tripo":
      // 3D models are routed through apps/api/lib/providers/3d/tripo.ts, not here.
      throw new Error(
        `createImageModel: sdkType 'tripo' does not produce images (provider=${template.provider}); use the 3d provider path`,
      )

    case "deepseek":
      throw new Error(
        `createImageModel: DeepSeek native adapter does not support image generation (provider=${template.provider})`,
      )

    default: {
      const _exhaustive: never = sdkType as never
      throw new Error(
        `createImageModel: unhandled sdkType '${String(_exhaustive)}' for provider '${template.provider}'`,
      )
    }
  }
}

/**
 * Creates a transcription model from a platform template.
 *
 * Transcription only flows through OpenAI-shaped APIs today. `google` /
 * `replicate` / `tripo` providers cannot serve transcription and throw.
 */
export function createTranscriptionModel(
  template: PlatformModelTemplate,
  decryptedApiKey: string,
  _options?: SdkCallOptions, // TODO(variant): merge variantExtra into SDK call when variants land
): TranscriptionModelResult {
  const sdkType = getSdkType(template)

  switch (sdkType) {
    case "openai": {
      const openai = createOpenAI({
        apiKey: decryptedApiKey,
        baseURL: template.base_url || undefined,
      })
      return openai.transcription(template.corresponding_model_name)
    }

    case "openai-compatible": {
      const openai = createOpenAI({
        apiKey: decryptedApiKey,
        baseURL: template.base_url || undefined,
      })
      console.log(
        "[TRANSCRIPTION] Using OpenAI-compatible transcription model:",
        template.base_url,
      )
      return openai.transcription(template.corresponding_model_name)
    }

    case "gateway": {
      // Gateway does not currently support transcription models directly.
      // Fall back to OpenAI-compatible call if the template provides a base_url.
      if (template.base_url) {
        const openai = createOpenAI({
          apiKey: decryptedApiKey,
          baseURL: template.base_url,
        })
        return openai.transcription(template.corresponding_model_name)
      }
      throw new Error("Gateway transcription requires base_url configuration")
    }

    case "google":
    case "replicate":
    case "tripo":
    case "deepseek":
      throw new Error(
        `createTranscriptionModel: sdkType '${sdkType}' does not support transcription (provider=${template.provider})`,
      )

    default: {
      const _exhaustive: never = sdkType as never
      throw new Error(
        `createTranscriptionModel: unhandled sdkType '${String(_exhaustive)}' for provider '${template.provider}'`,
      )
    }
  }
}

/**
 * Helper to check if a result is a NextResponse (error)
 */
export function isErrorResponse(result: unknown): result is NextResponse {
  return result instanceof NextResponse
}
