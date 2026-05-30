/**
 * Builtin (code-defined) model reroutes.
 *
 * PURPOSE — graceful handling of PERMANENTLY RETIRED models. A model will
 * eventually be removed from the catalog (deprecated, renamed, or pulled by the
 * provider), but games out in the wild keep calling its old id. Without a
 * reroute those calls would break. A builtin reroute maps the retired id to a
 * live replacement so existing games keep working:
 *
 *     retired model id  ──►  current replacement model
 *
 * Why BUILTIN (in code) rather than the admin-managed `model_reroutes` DB table:
 * permanent retirements should ship with the catalog, live in git, and never be
 * lost to an accidental admin edit. The DB table is for temporary / operational
 * reroutes; this file is for the permanent, code-owned ones.
 *
 * Resolution: routing-table seeds its reroute map with these FIRST, then
 * overlays DB reroutes — so an admin DB reroute can still override a builtin
 * one if ever needed. Chains are pre-expanded by the routing table
 * (`expandRerouteChains`), so a builtin source may target another reroute.
 *
 * The `target` MUST be a live catalog model name (or another reroute source).
 * The `source` is the retired id — it need NOT exist as a catalog model (in
 * fact you typically DELETE the retired model's file); it is resolved away
 * before provider selection.
 *
 * To retire a model: add a `"<retired id>": "<replacement>"` line here, then
 * delete the retired model's `models/*.ts` file.
 */
export const BUILTIN_REROUTES: Readonly<Record<string, string>> = {
  // deepseek-chat was retired (its file is deleted); it now points at the
  // current fast DeepSeek model. Mirrors DeepSeek's own upstream retirement:
  // they route deepseek-chat / deepseek-reasoner to deepseek-v4-flash.
  "deepseek-chat": "deepseek-v4-flash",
}
