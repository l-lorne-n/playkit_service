/**
 * Tests for the override application layer.
 *
 * To avoid pulling in a live Redis, we test the **pure functions**
 * (`applyBindingOverride`, `applyModelOverride`) by hand-constructing an
 * override object and projecting a binding from a fixture registry. The
 * Redis-touching helpers (`readBindingOverride`, etc.) are exercised in
 * integration tests at the apps/api layer where a real Redis is available.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  applyBindingOverride,
  applyModelOverride,
} from "../overrides"
import { projectBinding, projectModel } from "../projection"
import { buildRegistry } from "../registry"
import {
  fakeGoogle,
  fakeGptModel,
  fakeImageModel,
  fakeOpenAi,
} from "./_fixtures"

test("applyBindingOverride: enabled=false flips is_active", () => {
  const reg = buildRegistry(
    [fakeOpenAi, fakeGoogle],
    [fakeGptModel],
  )
  const rb = reg.bindingByCode.get("fake-gpt-mini@fake-openai")!
  const base = projectBinding(rb)
  assert.equal(base.is_active, true)
  const after = applyBindingOverride(base, { enabled: false })
  assert.equal(after.is_active, false)
})

test("applyBindingOverride: weight override applied", () => {
  const reg = buildRegistry(
    [fakeOpenAi, fakeGoogle],
    [fakeGptModel],
  )
  const rb = reg.bindingByCode.get("fake-gpt-mini@fake-openai")!
  const base = projectBinding(rb)
  assert.equal(base.weight, 100)
  const after = applyBindingOverride(base, { weight: 25 })
  assert.equal(after.weight, 25)
})

test("applyBindingOverride: undefined override is a no-op (returns base ref)", () => {
  const reg = buildRegistry(
    [fakeOpenAi, fakeGoogle],
    [fakeGptModel],
  )
  const rb = reg.bindingByCode.get("fake-gpt-mini@fake-openai")!
  const base = projectBinding(rb)
  assert.equal(applyBindingOverride(base, undefined), base)
})

test("applyBindingOverride: empty override leaves fields unchanged", () => {
  const reg = buildRegistry(
    [fakeOpenAi, fakeGoogle],
    [fakeGptModel],
  )
  const rb = reg.bindingByCode.get("fake-gpt-mini@fake-openai")!
  const base = projectBinding(rb)
  const after = applyBindingOverride(base, {})
  assert.equal(after.is_active, base.is_active)
  assert.equal(after.weight, base.weight)
})

test("applyModelOverride: failover fields applied; enabled handled by caller", () => {
  const base = projectModel(fakeImageModel)
  // Base has failover disabled by fixture
  assert.equal(base.enable_failover, false)
  const after = applyModelOverride(base, {
    failoverEnabled: true,
    failoverMaxAttempts: 7,
    failoverDelayMs: 250,
  })
  assert.equal(after.enable_failover, true)
  assert.equal(after.max_failover_attempts, 7)
  assert.equal(after.failover_delay_ms, 250)
})

test("applyModelOverride: enabled=false does NOT mutate group (caller flips templates)", () => {
  // Group-level disable is implemented by flipping every binding's
  // is_active=false in applyOverrides — `applyModelOverride` itself leaves the
  // group object intact (there's no is_active column on MPG).
  const base = projectModel(fakeGptModel)
  const after = applyModelOverride(base, { enabled: false })
  // No is_active on the group type, but the shallow shape should be identical
  // to base aside from spreads.
  assert.deepEqual(after, base)
})
