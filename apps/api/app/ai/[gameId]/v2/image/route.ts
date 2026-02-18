/**
 * AI Image Endpoint v2 (Game-scoped)
 * POST /ai/[gameId]/v2/image
 *
 * Game-scoped image generation with moderation, img2img, and inpainting support.
 * Default: PlayKit format (raw=false)
 */

import {
  createAIHandler,
  createOptionsHandler,
} from "@/lib/ai/handler/ai-handler"
import { handleImageRequest } from "@/lib/ai/handler/image-core"

export const OPTIONS = createOptionsHandler()

export const POST = createAIHandler(
  { modelType: "image", requireGameId: true, requireWallet: false, skipModelResolution: true },
  (ctx, request) => handleImageRequest(ctx, request, { defaultRaw: false }),
)
