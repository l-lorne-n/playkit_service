/**
 * Parity test — catalog ⇔ DB row hash equivalence.
 *
 * For every catalog binding, fetch the corresponding row from
 * `platform_model_templates JOIN model_provider_groups`, then assert that
 * `hashBinding(catalog)` === `hashDbTemplate(dbRow + group fields)`.
 *
 * Gated on `DATABASE_URL` — runs only when an env var is present (CI / a
 * developer who explicitly opts in by exporting one). Skipping it locally is
 * the right default; the unit tests in `hash.test.ts` already prove the
 * normalisation contract against fixtures.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { Pool } from "pg"
import { listAllResolvedBindings } from "../registry"
import { hashBinding, hashDbTemplate } from "../hash"
import type { PlatformModelTemplate } from "../../types"

const DATABASE_URL = process.env.DATABASE_URL

test("catalog ⇔ DB parity hash (requires DATABASE_URL)", async (t) => {
  if (!DATABASE_URL) {
    t.skip("DATABASE_URL not set; skipping parity test")
    return
  }

  const pool = new Pool({ connectionString: DATABASE_URL })
  try {
    const bindings = listAllResolvedBindings()
    assert.ok(bindings.length > 0, "registry has at least one binding")

    // Pull all live rows in one query for efficiency, then index by
    // (model_name, provider) — matches the catalog binding code uniquely.
    const result = await pool.query<
      PlatformModelTemplate & {
        // group-level capability fields not on the template row; we project
        // them into the row shape before hashing, mirroring how the legacy
        // loadFromDBAndCache denormalises MPG → templates.
        g_supports_audio_input: boolean | null
        g_max_input_audios: number | null
        g_supports_image_input: boolean | null
        g_max_input_images: number | null
        g_size_validation_mode: string | null
        g_size_validation_enum: string[] | null
        g_size_aspect_ratio_map: Record<string, string> | null
      }
    >(
      `SELECT
         t.id, t.model_name, t.corresponding_model_name, t.provider, t.base_url,
         t.api_key, t.key_reference, t.is_active, t.billing_enabled, t.billing_mode,
         t.model_type, t.is_multimodal_text_model,
         t.usd_cost_per_call, t.input_cost_usd_per_mtok, t.output_cost_usd_per_mtok,
         t.supports_image_input AS t_supports_image_input,
         t.max_input_images AS t_max_input_images,
         t.size_validation_mode AS t_size_validation_mode,
         t.size_validation_enum AS t_size_validation_enum,
         t.size_aspect_ratio_map AS t_size_aspect_ratio_map,
         t.weight, t.group_id,
         g.supports_audio_input AS g_supports_audio_input,
         g.max_input_audios     AS g_max_input_audios,
         g.supports_image_input AS g_supports_image_input,
         g.max_input_images     AS g_max_input_images,
         g.size_validation_mode AS g_size_validation_mode,
         g.size_validation_enum AS g_size_validation_enum,
         g.size_aspect_ratio_map AS g_size_aspect_ratio_map
       FROM platform_model_templates t
       JOIN model_provider_groups g ON t.group_id = g.id
       WHERE t.deleted_at IS NULL AND g.deleted_at IS NULL`,
    )
    type RowAny = { [k: string]: unknown }
    const byCode = new Map<string, RowAny>()
    for (const row of result.rows as unknown as RowAny[]) {
      const code = `${row.model_name as string}@${row.provider as string}`
      byCode.set(code, row)
    }

    let checked = 0
    const mismatches: string[] = []
    for (const rb of bindings) {
      const row = byCode.get(rb.code)
      if (!row) {
        mismatches.push(`${rb.code}: not present in DB`)
        continue
      }
      // Reconstruct a PlatformModelTemplate-shaped hash input. Capability /
      // size-validation fields live on the GROUP in the DB, so prefer the
      // group's value (catalog hash uses model-level capability).
      const hashRow = {
        ...row,
        supports_image_input:
          (row.g_supports_image_input as boolean | null) ?? false,
        max_input_images: (row.g_max_input_images as number | null) ?? null,
        supports_audio_input:
          (row.g_supports_audio_input as boolean | null) ?? false,
        max_input_audios:
          (row.g_max_input_audios as number | null) ?? null,
        size_validation_mode:
          (row.g_size_validation_mode as string | null) ?? "free",
        size_validation_enum:
          (row.g_size_validation_enum as string[] | null) ?? null,
        size_aspect_ratio_map:
          (row.g_size_aspect_ratio_map as Record<string, string> | null) ??
          null,
      } as unknown as PlatformModelTemplate & {
        supports_audio_input?: boolean
        max_input_audios?: number | null
      }

      const expected = hashBinding(rb)
      const actual = hashDbTemplate(hashRow)
      if (expected !== actual) {
        mismatches.push(
          `${rb.code}: catalog hash=${expected.slice(0, 12)}... db hash=${actual.slice(0, 12)}...`,
        )
      }
      checked += 1
    }

    if (mismatches.length > 0) {
      assert.fail(
        `parity check found ${mismatches.length} mismatches:\n  ` +
          mismatches.join("\n  "),
      )
    }
    assert.ok(checked > 0, "at least one binding was parity-checked")
    console.log(`parity test: ${checked} bindings matched`)
  } finally {
    await pool.end()
  }
})
