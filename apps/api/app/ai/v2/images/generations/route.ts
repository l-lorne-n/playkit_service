/**
 * OpenAI-Compatible Image Generation Endpoint
 * POST /ai/v2/images/generations
 *
 * Direct API endpoint for third-party tools (Cursor, ChatBox, etc.).
 * No gameId required, developer token only.
 * Default: OpenAI compatible format (raw=true)
 */

import {
  createAIHandler,
  createOptionsHandler,
} from "@/lib/ai/handler/ai-handler"
import { handleImageRequest } from "@/lib/ai/handler/image-core"

export const OPTIONS = createOptionsHandler()

export const POST = createAIHandler(
  { modelType: "image", requireGameId: false, requireWallet: false, skipModelResolution: true },
  (ctx, request) => handleImageRequest(ctx, request, { defaultRaw: true }),
)
