import "server-only"

import { listAllResolvedBindings, getProviderById } from "@playkit/db/model-catalog"

/**
 * Resolve where to send a live "is this key valid" probe for a provider.
 *
 * The probe is a minimal OpenAI-compatible chat completion against a model the
 * provider actually serves — the same wire path the runtime uses, so a 2xx (or
 * an auth-passing non-2xx) proves the key works. We derive the endpoint + model
 * from the code catalog, not hand-maintained config, so it tracks the real
 * bindings:
 *   - openai / openai-compatible bindings → `${effectiveBaseUrl}/chat/completions`
 *   - deepseek / gateway (catalog baseUrl is empty; native SDK) → their known
 *     OpenAI-compatible chat endpoint
 *
 * Native non-OpenAI protocols (google / anthropic / minimax / replicate / tripo)
 * use a different request shape; we report them as not auto-testable rather than
 * guess. A provider that serves multiple protocols (e.g. jiekou/302 expose both
 * an OpenAI-compatible and a native-Gemini binding under the same key) is
 * testable via its OpenAI-compatible binding — the key is identical.
 */

// Native-SDK providers whose catalog baseUrl is empty: their real OpenAI-compatible
// chat endpoint. Keyed by provider id (also matched via sdkType for safety).
const NATIVE_OPENAI_CHAT_BASE: Record<string, string> = {
  deepseek: "https://api.deepseek.com",
  gateway: "https://ai-gateway.vercel.sh/v1",
}

export type KeyTestTarget =
  | { ok: true; chatUrl: string; model: string }
  | { ok: false; reason: string }

const CHAT_TESTABLE = new Set(["openai", "openai-compatible", "deepseek", "gateway"])

export function resolveKeyTestTarget(providerId: string): KeyTestTarget {
  const provider = getProviderById(providerId)

  // Prefer a text-model binding whose effective sdkType speaks OpenAI-compatible
  // chat. Iterate all bindings for this provider and pick the first testable one.
  const bindings = listAllResolvedBindings().filter(
    (rb) => rb.provider.id === providerId && rb.model.modelType === "text",
  )
  if (bindings.length === 0) {
    return { ok: false, reason: "该 provider 没有可用于测试的文本模型，无法自动测试" }
  }

  for (const rb of bindings) {
    const sdkType = rb.binding.sdkType ?? rb.provider.sdkType
    if (!sdkType || !CHAT_TESTABLE.has(sdkType)) continue
    const model = rb.binding.correspondingModelName

    if (sdkType === "openai" || sdkType === "openai-compatible") {
      const base = (rb.binding.baseUrl ?? rb.provider.baseUrl).replace(/\/+$/, "")
      if (!base) continue
      return { ok: true, chatUrl: `${base}/chat/completions`, model }
    }
    // deepseek / gateway: empty catalog baseUrl → known native chat endpoint.
    const nativeBase = NATIVE_OPENAI_CHAT_BASE[providerId] ?? NATIVE_OPENAI_CHAT_BASE[sdkType]
    if (nativeBase) {
      return { ok: true, chatUrl: `${nativeBase}/chat/completions`, model }
    }
  }

  void provider
  return {
    ok: false,
    reason: "该 provider 仅提供非 OpenAI 兼容协议（如原生 Gemini/Anthropic/语音/图像），暂不支持一键测试",
  }
}

export type KeyTestVerdict = "valid" | "invalid" | "no_balance" | "authed_other"

/**
 * Run the probe. Returns the HTTP status and a verdict:
 *   - valid        → 2xx (the key worked end-to-end)
 *   - invalid      → 401/403 (auth rejected the key)
 *   - no_balance   → 402 (key is valid but the account is out of balance)
 *   - authed_other → any other status (auth PASSED — the key is usable — but the
 *                    probe request hit an unrelated error, e.g. a param quirk)
 * Throws on network/timeout so the caller can surface it distinctly.
 */
export async function probeChatKey(
  chatUrl: string,
  model: string,
  apiKey: string,
): Promise<{ status: number; verdict: KeyTestVerdict; detail: string }> {
  const res = await fetch(chatUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    // max_tokens 64: above reasoning models' minimum (they 400 on tiny budgets),
    // small enough to cost a fraction of a cent.
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: "ping" }],
      max_tokens: 64,
    }),
    signal: AbortSignal.timeout(20_000),
  })

  let detail = ""
  try {
    detail = (await res.text()).slice(0, 200)
  } catch {
    /* ignore body read errors */
  }

  let verdict: KeyTestVerdict
  if (res.ok) verdict = "valid"
  else if (res.status === 401 || res.status === 403) verdict = "invalid"
  else if (res.status === 402) verdict = "no_balance"
  else verdict = "authed_other"

  return { status: res.status, verdict, detail }
}
