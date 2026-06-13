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
 * Reasoning depth — the industry-standard enum (OpenAI `reasoning_effort`,
 * Anthropic `effort`, Gemini 3 `thinking_level`). Mapped to each provider's
 * native knob in `buildThinkingProviderOptions`.
 */
// Canonical single-knob contract. "off" explicitly disables reasoning (never
// rely on omission — Gemini AND OpenAI reason by default and would otherwise
// dead-air for 5–30s = the "fake streaming" burst). minimal..max are increasing
// depth.
export type Effort = "off" | "minimal" | "low" | "medium" | "high" | "max"

/**
 * Thinking/Reasoning configuration for AI models. Public contract is `effort`;
 * mapped to each provider's native format automatically.
 */
export interface ThinkingConfig {
  /**
   * Enable thinking/reasoning mode. Presence of `effort`/`budgetTokens` already
   * implies enabled; set `false` to force-disable.
   */
  enabled?: boolean

  /** Reasoning depth — the public contract. */
  effort?: Effort

  /**
   * @deprecated Use `effort`. Legacy numeric token budget; normalized to an
   * `effort` bucket via `budgetTokensToEffort`. Kept for backward compatibility.
   */
  budgetTokens?: number
}

/**
 * effort → token budget, for providers whose native knob is a number
 * (Anthropic `budgetTokens`, Gemini 2.5 `thinkingBudget`).
 */
export function effortToBudgetTokens(effort: Effort): number {
  switch (effort) {
    case "off":
      return 0
    case "minimal":
      return 1024
    case "low":
      return 4096
    case "medium":
      return 8192
    case "high":
      return 16384
    case "max":
      return 32768
  }
}

/** Deprecated-alias normalizer: bucket a legacy `budgetTokens` into an effort. */
export function budgetTokensToEffort(budgetTokens: number): Effort {
  if (budgetTokens <= 0) return "off"
  if (budgetTokens < 2000) return "minimal"
  if (budgetTokens < 5000) return "low"
  if (budgetTokens < 10000) return "medium"
  if (budgetTokens < 20000) return "high"
  return "max"
}

/**
 * Canonical effort for a thinking config: prefer `effort`, else bucket the
 * deprecated `budgetTokens`. Returns undefined when neither is set.
 */
export function resolveEffort(
  thinking: { effort?: Effort; budgetTokens?: number } | undefined,
): Effort | undefined {
  if (!thinking) return undefined
  if (thinking.effort) return thinking.effort
  if (typeof thinking.budgetTokens === "number") {
    return budgetTokensToEffort(thinking.budgetTokens)
  }
  return undefined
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
