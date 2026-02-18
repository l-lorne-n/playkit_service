/**
 * OpenAI-Compatible Chat Completions Endpoint
 * POST /ai/v2/chat/completions
 *
 * Direct API endpoint for third-party tools (Cursor, ChatBox, Continue, etc.).
 * No gameId required, developer token only.
 * Default: OpenAI compatible format (raw=true)
 */

import {
  createAIHandler,
  createOptionsHandler,
} from "@/lib/ai/handler/ai-handler"
import { handleChatRequest } from "@/lib/ai/handler/chat-core"

export const OPTIONS = createOptionsHandler()

export const POST = createAIHandler(
  { modelType: "chat", requireGameId: false, requireWallet: false, skipModelResolution: true },
  (ctx, request) => handleChatRequest(ctx, request, { defaultRaw: true }),
)
