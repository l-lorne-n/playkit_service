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
  image: string
  mimeType?: string
}

export type AudioContent = {
  type: "audio"
  audio: string
  mimeType?: string
}

export type FileContent = {
  type: "file"
  data: string
  mimeType: string
}

export type ContentBlock = TextContent | ImageContent | AudioContent | FileContent

export type MessageContent = string | ContentBlock[]

export interface ChatMessage {
  role: "system" | "user" | "assistant"
  content: MessageContent
}

export type ImageGenerationPrompt = string | {
  images: string[]
  text?: string
  mask?: string
}

export function buildImagePrompt(
  prompt?: string,
  images?: string[],
  mask?: string
): ImageGenerationPrompt {
  if (images && images.length > 0) {
    return {
      images,
      text: prompt,
      mask
    }
  }
  return prompt || ""
}
