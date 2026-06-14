import "server-only"
import { generateText } from "ai"
import { listAllResolvedBindings, projectBinding } from "@playkit/db/model-catalog"
import { ERROR_CODES } from "@playkit/common/errors"
import { createChatModel, isErrorResponse } from "./providers"
import { classifyAIError } from "./error-classifier"
import type { KeyTestVerdict } from "@playkit/common/provider-key-test"

/**
 * Canonical "does this key work" check — the SINGLE place keys are tested.
 *
 * It goes through OUR real serving code (`createChatModel` → a minimal
 * `generateText`), the exact path a game request uses, so the result is
 * meaningful: a key that passes here will actually serve traffic. Both the BYOK
 * studio-key test (dashboard) and the platform-key test (admin) call this via
 * the internal endpoint — no per-provider probe code is duplicated anywhere.
 *
 * Verdict:
 *   "ok"          → the call authenticated and ran (or failed only on an
 *                   unrelated request error — auth passed either way)
 *   "invalid"     → the provider rejected the key
 *   "no_balance"  → key is valid but the account is out of credit/quota
 *   "unreachable" → network / timeout; couldn't tell
 *   "unsupported" → no text model is served by this provider (can't chat-test)
 *
 * The verdict type lives in @playkit/common/provider-key-test (the shared caller)
 * so api + admin + dashboard all reference one definition.
 */
export type { KeyTestVerdict }

const TIMEOUT_MS = 20_000

export async function testProviderKey(provider: string, plaintextKey: string): Promise<KeyTestVerdict> {
  const key = plaintextKey?.trim()
  if (!key) return "invalid"

  // Pick any text-model binding served by this provider and project it to a
  // template — the same shape the runtime serves with.
  const rb = listAllResolvedBindings().find(
    (b) => b.provider.id === provider && b.model.modelType === "text",
  )
  if (!rb) return "unsupported"

  const template = { ...projectBinding(rb), api_key: key, api_key_id: null, api_key_pool: false }

  const model = createChatModel(template, key)
  if (isErrorResponse(model)) return "unsupported"

  try {
    await generateText({
      model,
      prompt: "hi",
      // Above reasoning models' minimum so a valid key gets a clean success
      // rather than a floor-related param error.
      maxOutputTokens: 64,
      abortSignal: AbortSignal.timeout(TIMEOUT_MS),
    })
    return "ok"
  } catch (err) {
    const { code } = classifyAIError(err)
    switch (code) {
      case ERROR_CODES.PROVIDER_AUTH_ERROR:
        return "invalid"
      case ERROR_CODES.PROVIDER_PAYMENT_REQUIRED:
        return "no_balance"
      case ERROR_CODES.NETWORK_ERROR:
      case ERROR_CODES.TIMEOUT_REACHED:
        return "unreachable"
      default:
        // Auth passed but the call hit an unrelated issue (e.g. a param error on
        // a reasoning model) → the key itself is usable.
        return "ok"
    }
  }
}
