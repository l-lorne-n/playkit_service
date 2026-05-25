import { test } from "node:test"
import assert from "node:assert/strict"
import { buildRegistry } from "../registry"
import { hashBinding, hashDbTemplate } from "../hash"
import { projectBinding } from "../projection"
import { fakeGoogle, fakeGptModel, fakeOpenAi } from "./_fixtures"

test("hashBinding: deterministic across calls", () => {
  const reg = buildRegistry([fakeOpenAi, fakeGoogle], [fakeGptModel])
  const rb = reg.bindingByCode.get("fake-gpt-mini@fake-openai")
  assert.ok(rb)
  const a = hashBinding(rb!)
  const b = hashBinding(rb!)
  assert.equal(a, b)
  // sha256 hex = 64 chars
  assert.equal(a.length, 64)
})

test("hashBinding: distinct bindings yield distinct hashes", () => {
  const reg = buildRegistry([fakeOpenAi, fakeGoogle], [fakeGptModel])
  const openai = reg.bindingByCode.get("fake-gpt-mini@fake-openai")!
  const google = reg.bindingByCode.get("fake-gpt-mini@fake-google")!
  assert.notEqual(hashBinding(openai), hashBinding(google))
})

test("hashBinding ⇔ hashDbTemplate parity via projection", () => {
  // Projecting a catalog binding into a PlatformModelTemplate row shape and
  // hashing that row MUST produce the same hash as hashing the binding direct.
  // This is the contract the on-DB parity test asserts against staging.
  const reg = buildRegistry([fakeOpenAi, fakeGoogle], [fakeGptModel])
  for (const code of [
    "fake-gpt-mini@fake-openai",
    "fake-gpt-mini@fake-google",
  ]) {
    const rb = reg.bindingByCode.get(code)
    assert.ok(rb, `binding ${code} not found`)
    const projected = projectBinding(rb!)
    // projection doesn't carry audio capability; hash defaults absent fields
    // to false/null, so the two sides agree without additional plumbing.
    const a = hashBinding(rb!)
    const b = hashDbTemplate(projected)
    assert.equal(b, a, `parity hash mismatch for ${code}`)
  }
})

test("hashDbTemplate: pricing decimal-string normalisation is order-tolerant", () => {
  // The hash should be insensitive to numeric formatting of pricing strings,
  // since DB rows arrive from Drizzle as numeric→string with variable scale.
  const reg = buildRegistry([fakeOpenAi, fakeGoogle], [fakeGptModel])
  const rb = reg.bindingByCode.get("fake-gpt-mini@fake-openai")!
  const baseline = hashBinding(rb)
  const projected = projectBinding(rb)
  // Re-format the pricing strings into equivalent forms
  const tweaked = {
    ...projected,
    // 0.00100000 ⇔ 0.001 ⇔ "0.0010" — all numerically equal.
    input_cost_usd_per_mtok: String(Number(projected.input_cost_usd_per_mtok)),
    output_cost_usd_per_mtok: String(Number(projected.output_cost_usd_per_mtok)),
    usd_cost_per_call: String(Number(projected.usd_cost_per_call)),
  }
  assert.equal(hashDbTemplate(tweaked), baseline)
})
