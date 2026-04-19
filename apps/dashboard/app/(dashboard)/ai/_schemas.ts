// AI Studio — Zod schemas for server actions / API routes.

import { z } from "zod"

export const CapabilityEnum = z.enum(["text", "image", "voice", "3d"])

export const SetChannelDefaultModelSchema = z.object({
  channelId: z.string().uuid("Invalid Channel ID"),
  capability: CapabilityEnum,
  modelGroupId: z.string().uuid("Invalid model group ID"),
  modelName: z.string().min(1).max(255),
})
export type SetChannelDefaultModelInput = z.infer<typeof SetChannelDefaultModelSchema>

export const UnsetChannelDefaultModelSchema = z.object({
  channelId: z.string().uuid("Invalid Channel ID"),
  capability: CapabilityEnum,
})
export type UnsetChannelDefaultModelInput = z.infer<typeof UnsetChannelDefaultModelSchema>

export const ToggleFavoriteSchema = z.object({
  modelName: z.string().min(1).max(255),
})
export type ToggleFavoriteInput = z.infer<typeof ToggleFavoriteSchema>

export const ChatMessageSchema = z.object({
  role: z.enum(["system", "user", "assistant"]),
  content: z.string(),
})

export const RunChatInputSchema = z.object({
  modelName: z.string().min(1),
  messages: z.array(ChatMessageSchema).min(1),
  temperature: z.number().min(0).max(2).default(0.7),
  maxTokens: z.number().int().positive().max(32_000).default(2048),
  systemPrompt: z.string().max(20_000).optional(),
  stream: z.boolean().default(true),
})
export type RunChatInput = z.infer<typeof RunChatInputSchema>

export const RunImageInputSchema = z.object({
  modelName: z.string().min(1),
  prompt: z.string().min(1).max(4000),
  size: z.string().optional(),
  n: z.number().int().min(1).max(4).default(1),
})
export type RunImageInput = z.infer<typeof RunImageInputSchema>
