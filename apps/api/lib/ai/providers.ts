import { NextResponse } from "next/server"
import { gateway, createGateway } from "ai"
import { createOpenAI } from "@ai-sdk/openai"
import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import { createReplicate } from "@ai-sdk/replicate"
import { createCorsResponse } from "@/lib/cors"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { generateUUID } from "@playkit/db"
import type { PlatformModelTemplate, ChatModelResult, ImageModelResult, TranscriptionModelResult } from "./types"

const Region = process.env.REGION || "LOCAL"

/**
 * Creates a region-blocked error response
 */
function createRegionBlockedResponse(): NextResponse {
  return createCorsResponse(
    {
      error: {
        code: ERROR_CODES.PROVIDER_UNSUPPORTED_REGION,
        message: getErrorMessage(ERROR_CODES.PROVIDER_UNSUPPORTED_REGION),
        traceId: generateUUID(),
      },
    },
    { status: 400 },
    undefined,
    true
  )
}

/**
 * Creates a chat/text model from a platform template
 * Supports: openai, google, zhipu, gitee, deepseek, compatible, v36, gateway
 */
export function createChatModel(
  template: PlatformModelTemplate,
  decryptedApiKey: string
): ChatModelResult {
  switch (template.provider) {
    case "openai": {
      if (Region === "DOMESTIC") {
        return createRegionBlockedResponse()
      }
      const openai = createOpenAI({
        apiKey: decryptedApiKey,
      })
      return openai(template.corresponding_model_name)
    }

    case "google": {
      if (Region === "DOMESTIC") {
        return createRegionBlockedResponse()
      }
      const google = createGoogleGenerativeAI({
        apiKey: decryptedApiKey,
      })
      return google(template.corresponding_model_name)
    }

    case "zhipu":
    case "gitee":
    case "deepseek":
    case "compatible":
    case "v36": {
      const compatible = createOpenAICompatible({
        name: template.provider,
        apiKey: decryptedApiKey,
        includeUsage: true,
        baseURL: template.base_url,
      })
      console.log("[AI] Using OpenAI-compatible model:", template.base_url)
      return compatible(template.corresponding_model_name)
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

    default:
      throw new Error(`Unsupported provider: ${template.provider}`)
  }
}

/**
 * Creates an image model from a platform template
 * Supports: openai, google, gitee, v36, compatible, gateway, replicate
 */
export function createImageModel(
  template: PlatformModelTemplate,
  decryptedApiKey: string
): ImageModelResult {
  switch (template.provider) {
    case "openai": {
      if (Region === "DOMESTIC") {
        return createRegionBlockedResponse()
      }
      const openai = createOpenAI({
        apiKey: decryptedApiKey,
        baseURL: template.base_url || undefined,
      })
      return openai.image(template.corresponding_model_name)
    }

    case "google": {
      if (Region === "DOMESTIC") {
        return createRegionBlockedResponse()
      }
      const google = createGoogleGenerativeAI({
        apiKey: decryptedApiKey,
      })
      return google.image(template.corresponding_model_name)
    }

    case "gitee":
    case "v36": {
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

    case "compatible": {
      const openai = createOpenAI({
        apiKey: decryptedApiKey,
        baseURL: template.base_url || undefined,
      })
      return openai.image(template.corresponding_model_name)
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
      if (Region === "DOMESTIC") {
        return createRegionBlockedResponse()
      }
      const replicate = createReplicate({
        apiToken: decryptedApiKey,
      })
      return replicate.image(template.corresponding_model_name)
    }

    default:
      throw new Error(`Unsupported image provider: ${template.provider}`)
  }
}

/**
 * Creates a transcription model from a platform template
 * Supports: openai, v36, compatible, gateway
 */
export function createTranscriptionModel(
  template: PlatformModelTemplate,
  decryptedApiKey: string
): TranscriptionModelResult {
  switch (template.provider) {
    case "openai": {
      if (Region === "DOMESTIC") {
        return createRegionBlockedResponse()
      }
      const openai = createOpenAI({
        apiKey: decryptedApiKey,
        baseURL: template.base_url || undefined,
      })
      return openai.transcription(template.corresponding_model_name)
    }

    case "v36":
    case "compatible": {
      const openai = createOpenAI({
        apiKey: decryptedApiKey,
        baseURL: template.base_url || undefined,
      })
      console.log(
        "[TRANSCRIPTION] Using OpenAI-compatible transcription model:",
        template.base_url
      )
      return openai.transcription(template.corresponding_model_name)
    }

    case "gateway": {
      // Gateway does not currently support transcription models directly
      // Fall back to OpenAI-compatible approach if base_url is provided
      if (template.base_url) {
        const openai = createOpenAI({
          apiKey: decryptedApiKey,
          baseURL: template.base_url,
        })
        return openai.transcription(template.corresponding_model_name)
      }
      throw new Error("Gateway transcription requires base_url configuration")
    }

    default:
      throw new Error(`Unsupported transcription provider: ${template.provider}`)
  }
}

/**
 * Helper to check if a result is a NextResponse (error)
 */
export function isErrorResponse(result: unknown): result is NextResponse {
  return result instanceof NextResponse
}
