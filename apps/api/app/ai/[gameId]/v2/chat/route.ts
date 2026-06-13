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

// Long thinking + answer streams can run for minutes; lift the function timeout
// above the platform default so a stream isn't truncated mid-response.
export const maxDuration = 300

export const OPTIONS = createOptionsHandler()

export const POST = createAIHandler(
  { modelType: "chat", requireGameId: true, requireWallet: false, skipModelResolution: true },
  (ctx, request) => handleChatRequest(ctx, request, {}),
)
