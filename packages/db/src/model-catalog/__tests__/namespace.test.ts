import { test } from "node:test"
import assert from "node:assert/strict"
import {
  CATALOG_NAMESPACE_UUID,
  codeToUuid,
  makeBindingCode,
  modelNameToUuid,
} from "../namespace"

test("CATALOG_NAMESPACE_UUID: locked-in production value", () => {
  // Failing this test means production anchor uuids would change. DO NOT
  // update the expected string without coordinating a full data migration.
  assert.equal(
    CATALOG_NAMESPACE_UUID,
    "8c0e1a4d-7b34-5e92-9f3c-d2a18f7e4b65",
  )
})

test("codeToUuid: deterministic across calls", () => {
  const a = codeToUuid("gpt-4o@openai")
  const b = codeToUuid("gpt-4o@openai")
  assert.equal(a, b)
})

test("codeToUuid: distinct inputs → distinct uuids", () => {
  const a = codeToUuid("gpt-4o@openai")
  const b = codeToUuid("gpt-4o@anthropic")
  assert.notEqual(a, b)
})

test("modelNameToUuid: differs from codeToUuid('model:name') prefix-sensitive", () => {
  // The 'model:' prefix avoids collisions with binding codes that happen to
  // share the same string.
  const direct = codeToUuid("gpt-4o")
  const prefixed = modelNameToUuid("gpt-4o")
  assert.notEqual(direct, prefixed)
})

test("makeBindingCode: simple concatenation contract", () => {
  assert.equal(makeBindingCode("gpt-4o", "openai"), "gpt-4o@openai")
  assert.equal(
    makeBindingCode("Qwen2.5-VL", "openai-compatible"),
    "Qwen2.5-VL@openai-compatible",
  )
})

test("uuid format: v5 (8-4-4-4-12, version=5)", () => {
  const u = codeToUuid("anything")
  assert.match(
    u,
    /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  )
})
