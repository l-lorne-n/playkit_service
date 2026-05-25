import { test } from "node:test"
import assert from "node:assert/strict"
import { resolveVariant } from "../variant"

test("resolveVariant: returns null for any input (forward-compat stub)", async () => {
  assert.equal(await resolveVariant("anything"), null)
  assert.equal(await resolveVariant(""), null)
  assert.equal(
    await resolveVariant("var_01J9F7K8N6Q3R4S5T6U7V8W9X0"),
    null,
  )
})
