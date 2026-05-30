/**
 * Builtin (code-defined) model reroutes.
 *
 * Unlike the admin-managed `model_reroutes` DB table (runtime, dynamic), these
 * are part of the catalog: a `source → target` alias baked into the routing
 * table at build time. Use them for structural aliases that should ship with
 * the code — e.g. keeping a stable public model name pointing at whatever the
 * current backing model is.
 *
 * Resolution: routing-table seeds its reroute map with these FIRST, then
 * overlays DB reroutes — so an admin DB reroute can still override a builtin
 * one if ever needed. Chains are pre-expanded by the routing table
 * (`expandRerouteChains`), so a builtin source may target another reroute.
 *
 * The `target` must be a real catalog model name (or another reroute source).
 * The `source` is a virtual name that need NOT exist as a catalog model — it is
 * resolved away before provider selection.
 */
export const BUILTIN_REROUTES: Readonly<Record<string, string>> = {
  // deepseek-chat is a stable alias for the current flagship fast DeepSeek model.
  "deepseek-chat": "deepseek-v4-flash",
}
