/**
 * SDK-facing default model ids.
 *
 * Stable virtual ids the SDK exposes for "give me the current best chat /
 * image / transcription / … model" use cases. Each entry pins one virtual id
 * to a concrete catalog model; changing the backing pick is a git edit here,
 * not a DB write or an admin click.
 *
 *     virtual id  ──►  current backing model
 *
 * Distinct from `BUILTIN_REROUTES` (retired ids → live replacement). Same
 * resolution mechanism in the routing table (both seed `rawReroutes` before
 * the DB overlay), but the semantics differ:
 *
 *   - BUILTIN_REROUTES sources are dead ids kept alive for compatibility.
 *   - DEFAULT_MODELS sources are PUBLIC ids designed to evolve over time as
 *     newer / better models land — bumping the target is the expected flow.
 *
 * Target MUST be a live catalog model name (or another reroute source).
 */
export const DEFAULT_MODELS: Readonly<Record<string, string>> = {
  "default-3d-model": "tripo-v3",
  "default-chat": "gemini-2.5-pro",
  "default-chat-fast": "gemini-2.5-flash",
  "default-image": "flux-1-schnell",
  "default-image-multimodal": "nano-banana",
  "default-transcription-model": "whisper-large",
}
