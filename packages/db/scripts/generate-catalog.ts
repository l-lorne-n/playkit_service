/**
 * ⚠️ DEFUNCT (do not run). This was the one-shot DB→code generator used during
 * the Stage-5 migration. It reads `model_provider_groups`, which migration 0013
 * DROPPED — so the query no longer resolves. Kept only as historical reference
 * (`sync-models-dev.ts` is the live spec updater now). It ALSO predates the
 * per-modelType capability discriminated union: its emitter (see the `cap`
 * builder near the bottom) writes `sizeValidation: null` and image-only fields
 * for every model type, which no longer typechecks. If ever revived, gate
 * capability-field emission on `modelType` to match `define.ts`.
 *
 * Catalog generator: reads `platform_model_templates JOIN model_provider_groups`
 * from a live DB (staging is expected; `DATABASE_URL` env required) and writes
 * the corresponding `model-catalog/providers/*.ts` + `models/*.ts` files plus
 * the `0011b` backfill migration.
 *
 * Idempotency: this script is the source of truth for the generated files.
 * Running it twice on the same DB produces byte-identical output (everything
 * is sorted by stable keys before serialisation; numeric pricing is normalised
 * to strings using the same rules the catalog hash uses).
 *
 * Anomalies abort the run rather than silently producing a half-broken catalog:
 *   - Standalone templates (group_id IS NULL) → abort.
 *   - Duplicate (model_name, provider) pairs → abort (UNIQUE would fail in 0011b).
 *   - A single `provider` literal spanning multiple base_urls → emits split
 *     provider ids with a host-suffix and prints rename suggestions.
 *
 * Output goes through prettier-friendly hand-rolled formatting (the build does
 * not depend on prettier in this script, so we keep the formatting predictable
 * by emitting a tight style that doesn't trigger reformatting).
 */
import * as fs from "node:fs"
import * as path from "node:path"
import { Pool } from "pg"

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const PROVIDER_DISPLAY_NAMES: Record<string, string> = {
  openai: "OpenAI",
  google: "Google",
  zhipu: "Zhipu AI",
  gitee: "Gitee AI",
  deepseek: "DeepSeek",
  compatible: "OpenAI Compatible",
  v36: "V36",
  "302ai": "302.AI",
  jiekou: "Jiekou.AI",
  gateway: "Vercel AI Gateway",
  replicate: "Replicate",
  tripo: "Tripo3D",
}

const SDK_TYPE_MAP: Record<string, string> = {
  openai: "openai",
  google: "google",
  zhipu: "openai-compatible",
  gitee: "openai-compatible",
  deepseek: "openai-compatible",
  compatible: "openai-compatible",
  v36: "openai-compatible",
  "302ai": "openai-compatible",
  jiekou: "openai-compatible",
  gateway: "gateway",
  replicate: "replicate",
  tripo: "tripo",
}

const REPO_ROOT = path.resolve(__dirname, "..")
const PROVIDERS_DIR = path.join(REPO_ROOT, "src/model-catalog/providers")
const MODELS_DIR = path.join(REPO_ROOT, "src/model-catalog/models")
const MIGRATIONS_DIR = path.join(REPO_ROOT, "migrations")

// ---------------------------------------------------------------------------
// Types mirroring DB JOIN row shape
// ---------------------------------------------------------------------------

interface JoinRow {
  // group fields
  group_id: string
  model_name: string
  model_type: string
  description: string | null
  icon: string | null
  enable_failover: boolean
  max_failover_attempts: number
  failover_delay_ms: number
  supports_image_input: boolean
  max_input_images: number | null
  supports_audio_input: boolean
  max_input_audios: number | null
  size_validation_mode: string | null
  size_validation_enum: string[] | null
  size_aspect_ratio_map: Record<string, string> | null

  // template fields
  template_id: string
  provider: string
  base_url: string
  key_reference: string | null
  corresponding_model_name: string
  weight: number
  billing_mode: string | null
  usd_cost_per_call: string
  input_cost_usd_per_mtok: string
  output_cost_usd_per_mtok: string
  billing_enabled: boolean
  is_multimodal_text_model: boolean | null
  is_active: boolean
  series: string | null
  speed: number | null
}

// Resolved-provider entry — may differ from raw `provider` if multiple base_urls
// forced a split.
interface ResolvedProviderEntry {
  id: string
  rawProvider: string
  displayName: string
  sdkType: string
  baseUrl: string
  keyRef: string
}

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

/** Strip a base_url to a host slug usable as a kebab-case suffix. */
function hostSuffix(baseUrl: string): string {
  if (!baseUrl) return "empty"
  try {
    const u = new URL(baseUrl)
    return u.host.replace(/[^a-z0-9-]/gi, "-").toLowerCase()
  } catch {
    return baseUrl.replace(/[^a-z0-9-]/gi, "-").toLowerCase()
  }
}

/** Decimal-string pricing normaliser (matches hash.ts normPricing). */
function normPricing(v: string | number | null | undefined): string {
  if (v == null) return "0.00000000"
  const n = typeof v === "string" ? Number(v) : v
  if (!Number.isFinite(n)) return "0.00000000"
  return n.toFixed(8)
}

/** Sanitise a modelName into a filename-safe slug. Preserves dots+underscores. */
function modelFilenameSlug(modelName: string): string {
  // The catalog regex allows letters/digits/-._ ; '/' is the only commonly seen
  // problem char. Replace any non-allowed → '-'. Keep dots so 'claude-opus-4.5'
  // stays readable.
  return modelName.replace(/[^a-zA-Z0-9._-]/g, "-")
}

/** Escape a string for emission inside a TS double-quoted literal. */
function tsString(s: string): string {
  return JSON.stringify(s)
}

/** Emit a JS literal for an unknown JSON value, indented. */
function tsJsonLiteral(v: unknown): string {
  return JSON.stringify(v)
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error(
      "DATABASE_URL env var is required (point this at the staging DB before generating).",
    )
  }

  const pool = new Pool({ connectionString: url })
  let rows: JoinRow[]
  try {
    // Safety pre-flight: standalone templates (group_id IS NULL) would make the
    // 0011b backfill produce NULLs that violate the NOT NULL constraint.
    const standalone = await pool.query<{ id: string }>(
      `SELECT id FROM platform_model_templates
       WHERE group_id IS NULL AND deleted_at IS NULL`,
    )
    if (standalone.rowCount && standalone.rowCount > 0) {
      throw new Error(
        `Found ${standalone.rowCount} standalone templates (group_id IS NULL): ${standalone.rows
          .map((r) => r.id)
          .join(", ")}. Assign them to a group before regenerating.`,
      )
    }

    const result = await pool.query<JoinRow>(
      `SELECT
         g.id  AS group_id,
         g.model_name,
         g.model_type,
         g.description,
         g.icon,
         g.enable_failover,
         g.max_failover_attempts,
         g.failover_delay_ms,
         g.supports_image_input,
         g.max_input_images,
         g.supports_audio_input,
         g.max_input_audios,
         g.size_validation_mode,
         g.size_validation_enum,
         g.size_aspect_ratio_map,
         t.id   AS template_id,
         t.provider,
         t.base_url,
         t.key_reference,
         t.corresponding_model_name,
         t.weight,
         t.billing_mode,
         t.usd_cost_per_call,
         t.input_cost_usd_per_mtok,
         t.output_cost_usd_per_mtok,
         t.billing_enabled,
         t.is_multimodal_text_model,
         t.is_active,
         t.series,
         t.speed
       FROM model_provider_groups g
       JOIN platform_model_templates t ON t.group_id = g.id
       WHERE g.deleted_at IS NULL AND t.deleted_at IS NULL
       ORDER BY g.model_name, t.provider`,
    )
    rows = result.rows
  } finally {
    await pool.end()
  }

  // -----------------------------------------------------------------------
  // Build provider definitions (with split-on-collision behaviour).
  // -----------------------------------------------------------------------
  // Group rows by (raw provider, base_url, key_reference). If a raw provider
  // has multiple distinct base_urls across the DB, we MUST split into
  // disambiguated catalog provider ids (e.g. compatible-api-deepinfra-com).
  const providerVariants = new Map<
    string,
    Map<string, { baseUrl: string; keyRef: string }>
  >()
  for (const r of rows) {
    const set = providerVariants.get(r.provider) ?? new Map()
    const key = `${r.base_url}|${r.key_reference ?? ""}`
    if (!set.has(key)) {
      set.set(key, {
        baseUrl: r.base_url,
        keyRef: r.key_reference ?? `${r.provider}:default`,
      })
    }
    providerVariants.set(r.provider, set)
  }

  // Map (raw provider, base_url) → resolved provider id
  const providerIdMap = new Map<string, string>()
  const providers: ResolvedProviderEntry[] = []
  const renameSuggestions: string[] = []
  const anomalies: string[] = []

  for (const rawProvider of [...providerVariants.keys()].sort()) {
    const variantSet = providerVariants.get(rawProvider)!
    // Sub-group by base_url alone — different key_refs for the same base_url
    // mean two distinct provider rows aren't required (key_ref selects keys
    // within a single provider). But different base_urls definitely are.
    const byBaseUrl = new Map<
      string,
      Array<{ baseUrl: string; keyRef: string }>
    >()
    for (const v of variantSet.values()) {
      const list = byBaseUrl.get(v.baseUrl) ?? []
      list.push(v)
      byBaseUrl.set(v.baseUrl, list)
    }

    const baseUrls = [...byBaseUrl.keys()].sort()
    if (baseUrls.length === 1) {
      // Simple case: one base_url for this raw provider.
      const variants = byBaseUrl.get(baseUrls[0])!
      // Pick a canonical keyRef: if any variant uses ":*" pool, prefer that;
      // otherwise sort and take the first. (Staging only has one variant per
      // base_url so this rarely matters.)
      variants.sort((a, b) => a.keyRef.localeCompare(b.keyRef))
      const chosen = variants[0]
      const id = rawProvider
      const displayName =
        PROVIDER_DISPLAY_NAMES[rawProvider] ?? rawProvider
      const sdkType = SDK_TYPE_MAP[rawProvider] ?? "openai-compatible"
      if (!SDK_TYPE_MAP[rawProvider]) {
        anomalies.push(
          `provider '${rawProvider}' has no entry in SDK_TYPE_MAP; defaulted to 'openai-compatible'`,
        )
      }
      providers.push({
        id,
        rawProvider,
        displayName,
        sdkType,
        baseUrl: chosen.baseUrl,
        keyRef: chosen.keyRef,
      })
      providerIdMap.set(`${rawProvider}|${chosen.baseUrl}`, id)
    } else {
      // Split: one provider id per distinct base_url.
      renameSuggestions.push(
        `provider '${rawProvider}' had ${baseUrls.length} distinct base_urls and was split; please pick better ids before commit.`,
      )
      for (const baseUrl of baseUrls) {
        const variants = byBaseUrl.get(baseUrl)!
        variants.sort((a, b) => a.keyRef.localeCompare(b.keyRef))
        const chosen = variants[0]
        const suffix = hostSuffix(baseUrl)
        const id = `${rawProvider}-${suffix}`
        const displayName = `${
          PROVIDER_DISPLAY_NAMES[rawProvider] ?? rawProvider
        } (${suffix})`
        const sdkType = SDK_TYPE_MAP[rawProvider] ?? "openai-compatible"
        if (!SDK_TYPE_MAP[rawProvider]) {
          anomalies.push(
            `provider '${rawProvider}' (split) has no entry in SDK_TYPE_MAP; defaulted to 'openai-compatible'`,
          )
        }
        providers.push({
          id,
          rawProvider,
          displayName,
          sdkType,
          baseUrl,
          keyRef: chosen.keyRef,
        })
        providerIdMap.set(`${rawProvider}|${baseUrl}`, id)
      }
    }
  }

  // Sort providers by id for deterministic emission
  providers.sort((a, b) => a.id.localeCompare(b.id))

  // -----------------------------------------------------------------------
  // Build models from the same rows
  // -----------------------------------------------------------------------
  interface ModelAccum {
    modelName: string
    modelType: string
    description: string
    icon: string | null
    series: string | null
    speed: number | null
    enable_failover: boolean
    max_failover_attempts: number
    failover_delay_ms: number
    supports_image_input: boolean
    max_input_images: number | null
    supports_audio_input: boolean
    max_input_audios: number | null
    size_validation_mode: string | null
    size_validation_enum: string[] | null
    size_aspect_ratio_map: Record<string, string> | null
    bindings: Array<{
      providerId: string
      correspondingModelName: string
      weight: number
      enabled: boolean
      billingMode: string
      usdCostPerCall: string
      inputUsdPerMtok: string
      outputUsdPerMtok: string
      billingEnabled: boolean
      isMultimodalTextModel: boolean
    }>
  }

  const models = new Map<string, ModelAccum>()
  // Track speed variance: per (modelName) collect distinct speed values across templates
  const speedVariance = new Map<string, Set<number | null>>()

  for (const r of rows) {
    let m = models.get(r.model_name)
    if (!m) {
      m = {
        modelName: r.model_name,
        modelType: r.model_type,
        description: r.description ?? "",
        icon: r.icon,
        series: r.series ?? null,
        speed: r.speed ?? null,
        enable_failover: r.enable_failover,
        max_failover_attempts: r.max_failover_attempts,
        failover_delay_ms: r.failover_delay_ms,
        supports_image_input: r.supports_image_input,
        max_input_images: r.max_input_images,
        supports_audio_input: r.supports_audio_input,
        max_input_audios: r.max_input_audios,
        size_validation_mode: r.size_validation_mode,
        size_validation_enum: r.size_validation_enum,
        size_aspect_ratio_map: r.size_aspect_ratio_map,
        bindings: [],
      }
      models.set(r.model_name, m)
    }
    speedVariance.set(
      r.model_name,
      (speedVariance.get(r.model_name) ?? new Set()).add(r.speed ?? null),
    )
    // Speed conflict: pick first non-null sorted by provider id (the first row
    // in sorted-provider order with a non-null speed wins). Since `rows` is
    // already ordered by model_name then provider, the first row with a
    // non-null speed is what we want.
    if (m.speed == null && r.speed != null) m.speed = r.speed
    if (!m.series && r.series) m.series = r.series

    const providerId = providerIdMap.get(`${r.provider}|${r.base_url}`)
    if (!providerId) {
      throw new Error(
        `internal: no resolved provider id for raw='${r.provider}' base='${r.base_url}'`,
      )
    }
    const billingMode = (() => {
      const v = (r.billing_mode ?? "token").toLowerCase()
      if (v === "token" || v === "call" || v === "hybrid") return v
      anomalies.push(
        `template '${r.model_name}@${r.provider}' has unknown billing_mode '${r.billing_mode}'; defaulted to 'token'`,
      )
      return "token"
    })()
    m.bindings.push({
      providerId,
      correspondingModelName: r.corresponding_model_name,
      weight: r.weight,
      enabled: r.is_active,
      billingMode,
      usdCostPerCall: normPricing(r.usd_cost_per_call),
      inputUsdPerMtok: normPricing(r.input_cost_usd_per_mtok),
      outputUsdPerMtok: normPricing(r.output_cost_usd_per_mtok),
      billingEnabled: r.billing_enabled,
      isMultimodalTextModel: r.is_multimodal_text_model === true,
    })
  }

  // Sort bindings inside each model by provider id for stable output.
  for (const m of models.values()) {
    m.bindings.sort((a, b) => a.providerId.localeCompare(b.providerId))
  }

  // Sort models by modelName for stable output.
  const sortedModels = [...models.values()].sort((a, b) =>
    a.modelName.localeCompare(b.modelName),
  )

  // Detect (model_name, provider) duplicates that would break the UNIQUE
  // constraint when 0011b runs.
  for (const m of sortedModels) {
    const seen = new Set<string>()
    for (const b of m.bindings) {
      if (seen.has(b.providerId)) {
        throw new Error(
          `duplicate binding for model '${m.modelName}' provider '${b.providerId}' — would violate UNIQUE(code) in 0011b. Resolve in the DB first.`,
        )
      }
      seen.add(b.providerId)
    }
  }

  // Variance warnings
  for (const [name, set] of speedVariance) {
    if (set.size > 1) {
      anomalies.push(
        `model '${name}' has per-template speed variance ${[...set].join("/")} — catalog kept ${
          models.get(name)?.speed ?? "null"
        } (first non-null in provider-sorted order)`,
      )
    }
  }

  // -----------------------------------------------------------------------
  // Emit provider files
  // -----------------------------------------------------------------------
  // Clear out any prior generated provider/model files so removals propagate.
  // Identify existing files (other than index.ts) and delete; we'll re-emit.
  for (const f of fs.readdirSync(PROVIDERS_DIR)) {
    if (f === "index.ts") continue
    fs.unlinkSync(path.join(PROVIDERS_DIR, f))
  }
  for (const f of fs.readdirSync(MODELS_DIR)) {
    if (f === "index.ts") continue
    fs.unlinkSync(path.join(MODELS_DIR, f))
  }

  for (const p of providers) {
    const content =
      `import { defineProvider } from "../define"\n\n` +
      `export default defineProvider({\n` +
      `  id: ${tsString(p.id)},\n` +
      `  displayName: ${tsString(p.displayName)},\n` +
      `  sdkType: ${tsString(p.sdkType)} as const,\n` +
      `  baseUrl: ${tsString(p.baseUrl)},\n` +
      `  keyRef: ${tsString(p.keyRef)},\n` +
      `})\n`
    fs.writeFileSync(
      path.join(PROVIDERS_DIR, `${p.id}.ts`),
      content,
      "utf8",
    )
  }

  // -----------------------------------------------------------------------
  // Emit model files
  // -----------------------------------------------------------------------
  // Slug → modelName collision tracking (defensive)
  const slugSeen = new Map<string, string>()

  for (const m of sortedModels) {
    const slug = modelFilenameSlug(m.modelName)
    const prev = slugSeen.get(slug)
    if (prev && prev !== m.modelName) {
      throw new Error(
        `model filename collision: '${prev}' and '${m.modelName}' both slug to '${slug}'`,
      )
    }
    slugSeen.set(slug, m.modelName)

    // Capability block
    const cap: string[] = []
    if (m.supports_image_input) {
      cap.push(`    supportsImageInput: true,`)
      if (m.max_input_images != null) {
        cap.push(`    maxInputImages: ${m.max_input_images},`)
      }
    }
    if (m.supports_audio_input) {
      cap.push(`    supportsAudioInput: true,`)
      if (m.max_input_audios != null) {
        cap.push(`    maxInputAudios: ${m.max_input_audios},`)
      }
    }
    // Size validation
    const mode = m.size_validation_mode
    if (mode === "enum" && m.size_validation_enum) {
      cap.push(`    sizeValidation: {`)
      cap.push(`      mode: "explicit" as const,`)
      cap.push(
        `      allowedSizes: ${tsJsonLiteral(m.size_validation_enum)} as const,`,
      )
      cap.push(`    },`)
    } else if (mode === "aspectRatio" && m.size_aspect_ratio_map) {
      cap.push(`    sizeValidation: {`)
      cap.push(`      mode: "aspect" as const,`)
      cap.push(
        `      aspectRatioMap: ${tsJsonLiteral(m.size_aspect_ratio_map)},`,
      )
      cap.push(`    },`)
    } else {
      cap.push(`    sizeValidation: null,`)
    }

    const displayParts: string[] = []
    displayParts.push(`    description: ${tsString(m.description)},`)
    if (m.icon) displayParts.push(`    icon: ${tsString(m.icon)},`)
    if (m.series) displayParts.push(`    series: ${tsString(m.series)},`)
    if (m.speed != null) displayParts.push(`    speed: ${m.speed},`)

    const bindingBlocks = m.bindings.map((b) => {
      const parts: string[] = []
      parts.push(`    {`)
      parts.push(`      provider: ${tsString(b.providerId)},`)
      parts.push(
        `      correspondingModelName: ${tsString(b.correspondingModelName)},`,
      )
      parts.push(`      weight: ${b.weight},`)
      parts.push(`      enabled: ${b.enabled},`)
      parts.push(`      pricing: {`)
      parts.push(`        billingMode: ${tsString(b.billingMode)} as const,`)
      parts.push(`        usdCostPerCall: ${tsString(b.usdCostPerCall)},`)
      parts.push(`        inputUsdPerMtok: ${tsString(b.inputUsdPerMtok)},`)
      parts.push(`        outputUsdPerMtok: ${tsString(b.outputUsdPerMtok)},`)
      parts.push(`        billingEnabled: ${b.billingEnabled},`)
      parts.push(`      },`)
      if (b.isMultimodalTextModel) {
        parts.push(`      isMultimodalTextModel: true,`)
      }
      parts.push(`    },`)
      return parts.join("\n")
    })

    const content =
      `import { defineModel } from "../define"\n\n` +
      `export default defineModel({\n` +
      `  modelName: ${tsString(m.modelName)},\n` +
      `  modelType: ${tsString(m.modelType)} as const,\n` +
      `  display: {\n` +
      `${displayParts.join("\n")}\n` +
      `  },\n` +
      `  capability: {\n` +
      `${cap.join("\n")}\n` +
      `  },\n` +
      `  failover: {\n` +
      `    enabled: ${m.enable_failover},\n` +
      `    maxAttempts: ${m.max_failover_attempts},\n` +
      `    delayMs: ${m.failover_delay_ms},\n` +
      `  },\n` +
      `  variantSupport: { kinds: [] as const },\n` +
      `  providers: [\n` +
      `${bindingBlocks.join("\n")}\n` +
      `  ],\n` +
      `})\n`

    fs.writeFileSync(
      path.join(MODELS_DIR, `${slug}.ts`),
      content,
      "utf8",
    )
  }

  // -----------------------------------------------------------------------
  // Rewrite barrels
  // -----------------------------------------------------------------------
  writeBarrel(
    path.join(PROVIDERS_DIR, "index.ts"),
    providers.map((p) => ({
      ident: identForId(p.id),
      fileSlug: p.id,
    })),
    "ALL_PROVIDERS",
    "ProviderDefinition",
  )

  writeBarrel(
    path.join(MODELS_DIR, "index.ts"),
    sortedModels.map((m) => ({
      ident: identForId(m.modelName),
      fileSlug: modelFilenameSlug(m.modelName),
    })),
    "ALL_MODELS",
    "CatalogModel",
  )

  // -----------------------------------------------------------------------
  // Emit 0011b migration (deterministic content)
  // -----------------------------------------------------------------------
  // The static SQL below uses `g.model_name || '@' || t.provider` as the code
  // formula. That equals the catalog binding code ONLY when no provider split
  // happened (catalog provider id === raw DB provider literal). If splits
  // occurred, the SQL would produce e.g. `foo@compatible` while the catalog
  // expects `foo@compatible-api-deepinfra-com`, silently desyncing
  // `t.id` (which is codeToUuid(catalogCode)) from anything FK-bound.
  //
  // Rather than emit a fragile CASE-expression backfill, refuse to write the
  // migration and force a human decision: rename the raw `provider` values in
  // the DB first, regenerate, then we'll emit a safe migration.
  if (renameSuggestions.length > 0) {
    throw new Error(
      "provider splits detected — the 0011b backfill SQL formula `model_name||'@'||provider` " +
        "would not match the catalog's split provider ids. Resolve the splits by renaming the " +
        "raw `provider` column in the DB to match the catalog ids, then re-run the generator. " +
        "Splits encountered:\n  - " +
        renameSuggestions.join("\n  - "),
    )
  }
  const migrationSql = `-- Backfill \`code\` on platform_model_templates from \`\${model_name}@\${provider}\` for ACTIVE rows only.
--
-- Why "active only" (deleted_at IS NULL):
-- Historical soft-deleted rows can carry duplicate (model_name, provider) combos —
-- e.g. admins historically updated pricing by inserting a new row + soft-deleting
-- the old one instead of UPDATE-in-place. There can be multiple soft-deleted rows
-- with the same \`model_name + provider\`. We do NOT want those to share a non-NULL
-- catalog code (which is meant to be unique), and we don't need them to: routing
-- and reconciliation always filter \`deleted_at IS NULL\`, so soft-deleted anchors
-- never participate in catalog lookups.
--
-- Active rows get the catalog code; soft-deleted rows keep code=NULL. The UNIQUE
-- INDEX over \`code\` permits multiple NULLs (standard SQL semantics), so
-- soft-deleted dupes are inert.
--
-- The catalog generator runs the same JOIN in TypeScript and refuses to emit this
-- migration if active-row (g.model_name, t.provider) is not unique — that's the
-- pre-flight gate; this file is generated, not hand-edited.

-- 1. Backfill active rows only.
UPDATE platform_model_templates t
SET code = g.model_name || '@' || t.provider
FROM model_provider_groups g
WHERE t.group_id = g.id AND t.code IS NULL AND t.deleted_at IS NULL;

-- 2. Partial-state recovery: an earlier (now-fixed) version of this migration
-- backfilled all rows including soft-deleted ones and SET NOT NULL. Drop NOT NULL
-- (idempotent: no-op if already nullable) and clear codes on soft-deleted rows
-- so the UNIQUE INDEX below can succeed.
ALTER TABLE platform_model_templates ALTER COLUMN code DROP NOT NULL;
UPDATE platform_model_templates SET code = NULL WHERE deleted_at IS NOT NULL;

-- 3. UNIQUE INDEX over code. Multiple NULLs are allowed under standard SQL UNIQUE
-- semantics, so soft-deleted rows with code=NULL don't conflict with each other.
CREATE UNIQUE INDEX IF NOT EXISTS platform_model_templates_code_unique ON platform_model_templates(code);
CREATE INDEX IF NOT EXISTS idx_platform_model_templates_code ON platform_model_templates(code);
`
  fs.writeFileSync(
    path.join(MIGRATIONS_DIR, "0011b_backfill_platform_model_templates_code.sql"),
    migrationSql,
    "utf8",
  )

  // -----------------------------------------------------------------------
  // Summary report
  // -----------------------------------------------------------------------
  const totalBindings = sortedModels.reduce((n, m) => n + m.bindings.length, 0)
  console.log("\n=== catalog generator summary ===")
  console.log(`providers: ${providers.length}`)
  console.log(`models:    ${sortedModels.length}`)
  console.log(`bindings:  ${totalBindings}`)
  if (renameSuggestions.length) {
    console.log("\n--- provider-id rename suggestions ---")
    for (const s of renameSuggestions) console.log("  - " + s)
  }
  if (anomalies.length) {
    console.log("\n--- anomalies / heuristic decisions ---")
    for (const a of anomalies) console.log("  - " + a)
  }
}

/** Convert an id like "302ai" or "claude-opus-4.5" into a safe JS identifier. */
function identForId(id: string): string {
  let s = id.replace(/[^a-zA-Z0-9_]/g, "_")
  if (/^[0-9]/.test(s)) s = "_" + s
  return s
}

interface BarrelEntry {
  ident: string
  fileSlug: string
}

function writeBarrel(
  filePath: string,
  entries: readonly BarrelEntry[],
  exportName: string,
  typeName: string,
): void {
  const existing = fs.readFileSync(filePath, "utf8")
  const startMarker = "// generated:start"
  const endMarker = "// generated:end"
  const startIdx = existing.indexOf(startMarker)
  const endIdx = existing.indexOf(endMarker)
  if (startIdx < 0 || endIdx < 0 || endIdx < startIdx) {
    throw new Error(
      `barrel ${filePath} missing generated:start / generated:end markers`,
    )
  }

  // Deduplicate identifiers (theoretically possible after sanitisation).
  const identCount = new Map<string, number>()
  const finalEntries = entries.map((e) => {
    const n = identCount.get(e.ident) ?? 0
    identCount.set(e.ident, n + 1)
    const ident = n === 0 ? e.ident : `${e.ident}_${n + 1}`
    return { ident, fileSlug: e.fileSlug }
  })

  const importLines = finalEntries
    .map((e) => `import ${e.ident} from "./${e.fileSlug}"`)
    .join("\n")
  const arrayLines = finalEntries.map((e) => `  ${e.ident},`).join("\n")

  const block =
    `${startMarker}\n` +
    `${importLines}\n` +
    `\n` +
    `export const ${exportName}: readonly ${typeName}[] = [\n` +
    `${arrayLines}\n` +
    `]\n` +
    `${endMarker}`

  const next =
    existing.slice(0, startIdx) +
    block +
    existing.slice(endIdx + endMarker.length)
  fs.writeFileSync(filePath, next, "utf8")
}

main().catch((err) => {
  console.error("catalog generator failed:", err)
  process.exit(1)
})
