import type { LanguageModel, ImageModel } from "ai"
import type { NextResponse } from "next/server"

// Re-export PlatformModelTemplate from db/types for consistency
export type { PlatformModelTemplate } from "@playkit/db"

/**
 * Gateway configuration options
 */
export interface GatewayConfig {
  /** Custom base URL for the gateway */
  baseURL?: string
  /** API key for authentication */
  apiKey?: string
  /** Custom headers */
  headers?: Record<string, string>
  /** Whether to use OIDC authentication (default: true on Vercel) */
  useOidc?: boolean
}

/**
 * Gateway provider options for routing control
 */
export interface GatewayProviderOptions {
  /** Model routing preferences */
  routing?: {
    /** Preferred providers in order */
    preferredProviders?: string[]
    /** Fallback behavior */
    fallback?: boolean
  }
}

/**
 * Supported provider types
 */
export type ProviderType =
  | "openai"
  | "google"
  | "zhipu"
  | "gitee"
  | "deepseek"
  | "compatible"
  | "v36"
  | "gateway"
  | "replicate"
  | "302ai"
  | "jiekou"

/**
 * Result specifically for chat/text models
 */
export type ChatModelResult = LanguageModel | NextResponse

/**
 * Result specifically for image models
 */
export type ImageModelResult = ImageModel | NextResponse

/**
 * Result specifically for transcription models
 */
export type TranscriptionModelResult =
  | ReturnType<ReturnType<typeof import("@ai-sdk/openai").createOpenAI>["transcription"]>
  | NextResponse

/**
 * Thinking/Reasoning configuration for AI models
 * Uses unified budgetTokens parameter, automatically mapped to provider-specific formats
 */
export interface ThinkingConfig {
  /**
   * Enable thinking/reasoning mode
   */
  enabled?: boolean

  /**
   * Budget in tokens for thinking/reasoning
   * - Anthropic: Used directly (minimum 1024 tokens)
   * - OpenAI: Mapped to reasoningEffort (minimal/low/medium/high/xhigh)
   * - Google: Used directly as thinkingBudget
   */
  budgetTokens?: number
}

/**
 * Maps budgetTokens to OpenAI reasoningEffort level
 * @param budgetTokens - Token budget for reasoning
 * @returns OpenAI reasoning effort level
 */
export function mapBudgetToReasoningEffort(budgetTokens: number): "minimal" | "low" | "medium" | "high" | "xhigh" {
  if (budgetTokens < 2000) return "minimal"
  if (budgetTokens < 5000) return "low"
  if (budgetTokens < 10000) return "medium"
  if (budgetTokens < 20000) return "high"
  return "xhigh"
}

/**
 * Content block types for multimodal messages
 */
export type TextContent = {
  type: "text"
  text: string
}

export type ImageContent = {
  type: "image"
  /**
   * Image data - can be URL, base64 string, or data URL
   */
  image: string
  /**
   * Optional MIME type (e.g., "image/png", "image/jpeg")
   */
  mimeType?: string
}

export type AudioContent = {
  type: "audio"
  /**
   * Audio data - can be URL, base64 string, or data URL
   */
  audio: string
  /**
   * Optional MIME type (e.g., "audio/wav", "audio/mp3")
   */
  mimeType?: string
}

export type FileContent = {
  type: "file"
  /**
   * File data - can be URL, base64 string, or data URL
   */
  data: string
  /**
   * MIME type of the file
   */
  mimeType: string
}

/**
 * Union of all content block types
 */
export type ContentBlock = TextContent | ImageContent | AudioContent | FileContent

/**
 * Message content can be a string or array of content blocks
 */
export type MessageContent = string | ContentBlock[]

/**
 * Chat message with multimodal support
 */
export interface ChatMessage {
  role: "system" | "user" | "assistant"
  content: MessageContent
}

/**
 * Image generation prompt with optional image input support
 * Supports text-to-image, img2img, and inpainting modes
 */
export type ImageGenerationPrompt = string | {
  /**
   * Input images for img2img or inpainting
   * Can be URLs, base64 strings, or data URLs
   */
  images: string[]
  /**
   * Optional text prompt for image modification
   */
  text?: string
  /**
   * Optional mask image for inpainting
   * Areas to modify should be transparent or white
   */
  mask?: string
}

/**
 * Builds the appropriate prompt format for generateImage
 * @param prompt - Text prompt (optional for img2img)
 * @param images - Input images array (optional)
 * @param mask - Mask image for inpainting (optional)
 * @returns Formatted prompt for AI SDK generateImage
 */
export function buildImagePrompt(
  prompt?: string,
  images?: string[],
  mask?: string
): ImageGenerationPrompt {
  if (images && images.length > 0) {
    // Image input mode (img2img / inpainting)
    return {
      images,
      text: prompt,
      mask
    }
  }
  // Text-only mode (text-to-image)
  return prompt || ""
}
