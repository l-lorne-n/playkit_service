// AI Studio — Zod schemas for server actions.
//
// Note: chat/image/voice/3D request schemas now live in the JS SDK
// (`playkit-sdk`) since the dashboard dog-foods it. Anything here is purely
// for dashboard-local server actions like favorites toggling.

import { z } from "zod"

export const CapabilityEnum = z.enum(["text", "image", "stt", "tts", "3d"])

export const ToggleFavoriteSchema = z.object({
  modelName: z.string().min(1).max(255),
})
export type ToggleFavoriteInput = z.infer<typeof ToggleFavoriteSchema>
