/**
 * Builtin (code-defined) model reroutes.
 *
 * PURPOSE — graceful handling of PERMANENTLY RETIRED models. A model has been
 * removed from the catalog (deprecated, renamed, or pulled by the provider),
 * but games out in the wild keep calling its old id. Without a reroute those
 * calls would break. A builtin reroute maps the retired id to a live
 * replacement so existing games keep working:
 *
 *     retired model id  ──►  current replacement model
 *
 * For SDK-facing stable virtual ids (`default-chat`, `default-image`, …) see
 * `default-models.ts` — those are a separate map with different semantics
 * (current best-of-class pick), even though the routing table consumes both
 * the same way.
 *
 * Why BUILTIN (in code) rather than the admin-managed `model_reroutes` DB
 * table: permanent retirements should ship with the catalog, live in git, and
 * never be lost to an accidental admin edit. The DB table is for temporary /
 * operational reroutes; this file is for the permanent, code-owned ones.
 *
 * Resolution: routing-table seeds its reroute map with these FIRST, then
 * overlays DB reroutes — so an admin DB row can still override a builtin one
 * if ever needed. Chains are pre-expanded by the routing table
 * (`expandRerouteChains`), so a builtin source may target another reroute.
 *
 * The `target` MUST be a live catalog model name (or another reroute source).
 * The `source` is the retired id — it need NOT exist as a catalog model (in
 * fact you typically DELETE the retired model's `models/*.ts` file); it is
 * resolved away before provider selection.
 *
 * To retire a model: add a `"<retired id>": "<replacement>"` line here, then
 * delete the retired model's `models/*.ts` file.
 */
export const BUILTIN_REROUTES: Readonly<Record<string, string>> = {
  "claude-3-7-sonnet": "claude-opus-4.5",
  "deepseek-chat": "deepseek-v4-flash",
  "deepseek-reasoner": "deepseek-v4-pro",
  "gpt-4o": "gemini-2.5-flash",
  "gpt-4o-mini": "gemini-2.5-flash",
  "gpt-image-1": "nano-banana",
  "gpt-oss-120b": "gemini-2.5-flash",
  "GLM-4.5-Air": "gemini-2.5-flash",
  "kimi-k2": "gemini-2.5-flash",
  Midjourney: "flux-1-schnell",
  "Qwen-Image": "flux-1-schnell",
  "Qwen3-235B": "gemini-2.5-flash",
  "Yi-34B-Chat": "gemini-2.5-flash",
}
