/**
 * AI Chat Endpoint v2 (Game-scoped)
 * POST /ai/[gameId]/v2/chat
 *
 * Game-scoped chat endpoint with full moderation support.
 * Default: PlayKit format (raw=false)
 */

import {
  createAIHandler,
  createOptionsHandler,
} from "@/lib/ai/handler/ai-handler"
import { handleChatRequest } from "@/lib/ai/handler/chat-core"

export const OPTIONS = createOptionsHandler()

export const POST = createAIHandler(
  { modelType: "chat", requireGameId: true, requireWallet: false, skipModelResolution: true },
  (ctx, request) => handleChatRequest(ctx, request, { defaultRaw: false }),
)
