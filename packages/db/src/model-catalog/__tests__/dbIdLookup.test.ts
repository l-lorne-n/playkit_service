/**
 * Behavioral coverage for `projectBinding(rb, dbIdLookup)`.
 *
 * Staging carries 19 historical `platform_model_templates` rows whose `id` is
 * a random pre-uuidv5 UUID. Existing FKs (model_usage.template_id,
 * generation_tasks.template_id) reference those random ids. If the routing
 * table emitted the catalog-derived `codeToUuid(code)` id, the next INSERT
 * touching those FKs would fail.
 *
 * `dbIdLookup` is the bridge: a `Map<code, dbId>` populated by routing-table
 * from `SELECT id, code FROM platform_model_templates WHERE deleted_at IS NULL`.
 * `projectBinding` consults it and emits the DB id when present, else falls
 * back to the deterministic uuidv5. These tests pin that contract.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { buildRegistry } from "../registry"
import { projectBinding } from "../projection"
import { codeToUuid } from "../namespace"
import {
  fakeGoogle,
  fakeGptModel,
  fakeImageModel,
  fakeOpenAi,
} from "./_fixtures"

test("projectBinding: no lookup → id = anchorUuid (uuidv5(code))", () => {
  const reg = buildRegistry([fakeOpenAi], [fakeImageModel])
  const rb = reg.bindingByCode.get("fake-image-v1@fake-openai")
  assert.ok(rb)
  const t = projectBinding(rb!)
  // Default backward-compatible behavior: uuidv5 derivation.
  assert.equal(t.id, codeToUuid("fake-image-v1@fake-openai"))
  assert.equal(t.id, rb!.anchorUuid)
})

test("projectBinding: lookup hit → id = DB-actual id (not uuidv5)", () => {
  const reg = buildRegistry([fakeOpenAi], [fakeImageModel])
  const rb = reg.bindingByCode.get("fake-image-v1@fake-openai")!
  // Simulate a historical row whose id was assigned before the uuidv5 strategy.
  const HISTORICAL_RANDOM_ID = "11111111-2222-3333-4444-555555555555"
  const lookup = new Map<string, string>([[rb.code, HISTORICAL_RANDOM_ID]])
  const t = projectBinding(rb, lookup)
  assert.equal(t.id, HISTORICAL_RANDOM_ID)
  // Sanity: this is decidedly NOT the deterministic uuid.
  assert.notEqual(t.id, codeToUuid(rb.code))
})

test("projectBinding: lookup miss falls back to uuidv5 even when other entries exist", () => {
  // Mixed batch: gpt has two bindings; only one is in the lookup. The other
  // must fall back to its uuidv5 anchor (it's a freshly catalog-added binding
  // the reconciler will INSERT later).
  const reg = buildRegistry(
    [fakeOpenAi, fakeGoogle],
    [fakeGptModel],
  )
  const openaiRb = reg.bindingByCode.get("fake-gpt-mini@fake-openai")!
  const googleRb = reg.bindingByCode.get("fake-gpt-mini@fake-google")!

  const OPENAI_HISTORICAL_ID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
  const lookup = new Map<string, string>([
    [openaiRb.code, OPENAI_HISTORICAL_ID],
    // Note: googleRb intentionally NOT in lookup.
  ])

  const openaiTpl = projectBinding(openaiRb, lookup)
  const googleTpl = projectBinding(googleRb, lookup)

  // openai (lookup hit) → historical id
  assert.equal(openaiTpl.id, OPENAI_HISTORICAL_ID)
  // google (lookup miss) → uuidv5 fallback
  assert.equal(googleTpl.id, codeToUuid(googleRb.code))
  assert.equal(googleTpl.id, googleRb.anchorUuid)
})

test("projectBinding: empty lookup behaves like no lookup", () => {
  const reg = buildRegistry([fakeOpenAi], [fakeImageModel])
  const rb = reg.bindingByCode.get("fake-image-v1@fake-openai")!
  const t = projectBinding(rb, new Map())
  // No entry for this code → uuidv5 fallback.
  assert.equal(t.id, codeToUuid(rb.code))
})

test("projectBinding: lookup does not influence non-id fields", () => {
  // Lookup must only swap the `id`. Every other projected field should be
  // identical to the no-lookup projection.
  const reg = buildRegistry([fakeOpenAi], [fakeImageModel])
  const rb = reg.bindingByCode.get("fake-image-v1@fake-openai")!
  const HISTORICAL_RANDOM_ID = "ffffffff-eeee-dddd-cccc-bbbbbbbbbbbb"

  const baseline = projectBinding(rb)
  const overlaid = projectBinding(
    rb,
    new Map([[rb.code, HISTORICAL_RANDOM_ID]]),
  )

  const baselineSansId = { ...baseline, id: undefined }
  const overlaidSansId = { ...overlaid, id: undefined }
  assert.deepEqual(overlaidSansId, baselineSansId)
  assert.equal(overlaid.id, HISTORICAL_RANDOM_ID)
  assert.equal(baseline.id, rb.anchorUuid)
})
