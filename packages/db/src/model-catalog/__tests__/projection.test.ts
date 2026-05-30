import { test } from "node:test"
import assert from "node:assert/strict"
import { buildRegistry } from "../registry"
import { projectBinding, projectModel } from "../projection"
import { codeToUuid, modelNameToUuid } from "../namespace"
import {
  fakeGoogle,
  fakeGptModel,
  fakeImageModel,
  fakeOpenAi,
} from "./_fixtures"

// Field-name expectations are derived from the actual PlatformModelTemplate
// type definition in packages/db/src/types.ts. If the type changes, this test
// must change with it.
const EXPECTED_TEMPLATE_KEYS = new Set<string>([
  "id",
  "model_name",
  "corresponding_model_name",
  "provider",
  "base_url",
  "api_key",
  "api_key_id",
  "api_key_pool",
  "key_reference",
  "usd_cost_per_call",
  "input_cost_usd_per_mtok",
  "output_cost_usd_per_mtok",
  "is_active",
  "is_recommended",
  "billing_enabled",
  "billing_mode",
  "model_type",
  "model_description",
  "series",
  "icon",
  "speed",
  "size_validation_mode",
  "size_validation_max_width",
  "size_validation_max_height",
  "size_validation_multiplier",
  "size_validation_enum",
  "size_aspect_ratio_map",
  "deleted_at",
  "created_at",
  "updated_at",
  "group_id",
  "weight",
  "supports_image_input",
  "max_input_images",
  "is_multimodal_text_model",
  "context_window",
  "max_output_tokens",
  "supports_reasoning",
  "supports_tool_call",
  "supports_structured_output",
  "models_dev_provider_id",
  "models_dev_model_id",
  "models_dev_snapshot",
])

const EXPECTED_GROUP_KEYS = new Set<string>([
  "id",
  "model_name",
  "model_type",
  "description",
  "enable_failover",
  "max_failover_attempts",
  "failover_delay_ms",
  "icon",
  "created_at",
  "updated_at",
  "deleted_at",
  "supports_image_input",
  "max_input_images",
  "is_multimodal_text_model",
  "supports_audio_input",
  "max_input_audios",
  "size_validation_mode",
  "size_validation_max_width",
  "size_validation_max_height",
  "size_validation_multiplier",
  "size_validation_enum",
  "size_aspect_ratio_map",
])

test("projectBinding: emits all expected PlatformModelTemplate fields", () => {
  const reg = buildRegistry(
    [fakeOpenAi, fakeGoogle],
    [fakeGptModel, fakeImageModel],
  )
  const rb = reg.bindingByCode.get("fake-gpt-mini@fake-openai")
  assert.ok(rb)
  const t = projectBinding(rb!)

  const keys = new Set(Object.keys(t))
  for (const expected of EXPECTED_TEMPLATE_KEYS) {
    assert.ok(
      keys.has(expected),
      `missing field '${expected}' in projectBinding output`,
    )
  }
})

test("projectBinding: derived ids and pool flag", () => {
  const reg = buildRegistry([fakeOpenAi], [fakeImageModel])
  const rb = reg.bindingByCode.get("fake-image-v1@fake-openai")!
  const t = projectBinding(rb)
  assert.equal(t.id, codeToUuid("fake-image-v1@fake-openai"))
  assert.equal(t.group_id, modelNameToUuid("fake-image-v1"))
  // fake-openai uses 'fake-openai:*' → pool mode
  assert.equal(t.api_key_pool, true)
  // Catalog never holds plaintext keys.
  assert.equal(t.api_key, null)
  assert.equal(t.api_key_id, null)
  assert.equal(t.key_reference, "fake-openai:*")
  // is_active is always true at projection layer.
  assert.equal(t.is_active, true)
})

test("projectBinding: 'aspect' sizeValidation → 'aspectRatio' with map", () => {
  const reg = buildRegistry([fakeOpenAi], [fakeImageModel])
  const rb = reg.bindingByCode.get("fake-image-v1@fake-openai")!
  const t = projectBinding(rb)
  assert.equal(t.size_validation_mode, "aspectRatio")
  assert.deepEqual(t.size_aspect_ratio_map, {
    "1:1": "1024x1024",
    "16:9": "1792x1024",
  })
  assert.equal(t.size_validation_enum, null)
})

test("projectBinding: null sizeValidation → 'free'", () => {
  const reg = buildRegistry([fakeOpenAi, fakeGoogle], [fakeGptModel])
  const rb = reg.bindingByCode.get("fake-gpt-mini@fake-openai")!
  const t = projectBinding(rb)
  assert.equal(t.size_validation_mode, "free")
  assert.equal(t.size_validation_enum, null)
  assert.equal(t.size_aspect_ratio_map, null)
})

test("projectBinding: pool flag false for explicit key name", () => {
  const reg = buildRegistry(
    [fakeOpenAi, fakeGoogle],
    [fakeGptModel],
  )
  const rb = reg.bindingByCode.get("fake-gpt-mini@fake-google")!
  const t = projectBinding(rb)
  // fake-google uses 'fake-google:primary' → not pool
  assert.equal(t.api_key_pool, false)
  assert.equal(t.key_reference, "fake-google:primary")
})

test("projectBinding: models.dev-aligned specs flow from capability", () => {
  const reg = buildRegistry([fakeOpenAi, fakeGoogle], [fakeGptModel])
  const t = projectBinding(reg.bindingByCode.get("fake-gpt-mini@fake-openai")!)
  assert.equal(t.context_window, 128000)
  assert.equal(t.max_output_tokens, 16384)
  assert.equal(t.supports_reasoning, true)
  assert.equal(t.supports_tool_call, true)
  assert.equal(t.supports_structured_output, true)
  // modelsDevId split into the legacy anchor fields.
  assert.equal(t.models_dev_provider_id, "fake-openai")
  assert.equal(t.models_dev_model_id, "gpt-4o-mini")
})

test("projectBinding: missing models.dev specs default to null/false", () => {
  // fakeImageModel declares no modelsDevId and no spec fields.
  const reg = buildRegistry([fakeOpenAi], [fakeImageModel])
  const t = projectBinding(reg.bindingByCode.get("fake-image-v1@fake-openai")!)
  assert.equal(t.context_window, null)
  assert.equal(t.max_output_tokens, null)
  assert.equal(t.supports_reasoning, false)
  assert.equal(t.models_dev_provider_id, null)
  assert.equal(t.models_dev_model_id, null)
})

test("projectModel: emits all expected ModelProviderGroup fields", () => {
  const g = projectModel(fakeGptModel)
  const keys = new Set(Object.keys(g))
  for (const expected of EXPECTED_GROUP_KEYS) {
    assert.ok(
      keys.has(expected),
      `missing field '${expected}' in projectModel output`,
    )
  }
})

test("projectModel: id equals modelNameToUuid(modelName)", () => {
  const g = projectModel(fakeGptModel)
  assert.equal(g.id, modelNameToUuid("fake-gpt-mini"))
  assert.equal(g.model_name, "fake-gpt-mini")
})

test("projectModel: failover fields wired through", () => {
  const g = projectModel(fakeGptModel)
  assert.equal(g.enable_failover, true)
  assert.equal(g.max_failover_attempts, 3)
  assert.equal(g.failover_delay_ms, 500)
})
