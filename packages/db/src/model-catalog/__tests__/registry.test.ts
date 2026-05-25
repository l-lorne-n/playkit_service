import { test } from "node:test"
import assert from "node:assert/strict"
import { buildRegistry } from "../registry"
import { codeToUuid, makeBindingCode } from "../namespace"
import { defineModel, defineProvider } from "../define"
import {
  fakeGoogle,
  fakeGptModel,
  fakeImageModel,
  fakeOpenAi,
} from "./_fixtures"

test("buildRegistry: indexes providers, models, bindings correctly", () => {
  const reg = buildRegistry(
    [fakeOpenAi, fakeGoogle],
    [fakeGptModel, fakeImageModel],
  )

  assert.equal(reg.providerById.get("fake-openai"), fakeOpenAi)
  assert.equal(reg.modelByName.get("fake-gpt-mini"), fakeGptModel)

  // Binding: fake-gpt-mini has 2 providers
  assert.equal(reg.bindingsByModel.get("fake-gpt-mini")?.length, 2)
  // fake-image-v1 has 1 provider
  assert.equal(reg.bindingsByModel.get("fake-image-v1")?.length, 1)

  // Total: 3 bindings
  assert.equal(reg.allResolvedBindings.length, 3)

  // Each binding has correct code + anchorUuid
  const gptOpenai = reg.bindingByCode.get("fake-gpt-mini@fake-openai")
  assert.ok(gptOpenai)
  assert.equal(gptOpenai!.code, "fake-gpt-mini@fake-openai")
  assert.equal(
    gptOpenai!.anchorUuid,
    codeToUuid("fake-gpt-mini@fake-openai"),
  )
  // Lookup by anchor uuid works
  assert.equal(
    reg.bindingByAnchorUuid.get(gptOpenai!.anchorUuid),
    gptOpenai,
  )
})

test("buildRegistry: rejects duplicate provider ids", () => {
  assert.throws(
    () => buildRegistry([fakeOpenAi, fakeOpenAi], []),
    /duplicate provider id/,
  )
})

test("buildRegistry: rejects duplicate model names", () => {
  assert.throws(
    () =>
      buildRegistry(
        [fakeOpenAi, fakeGoogle],
        [fakeGptModel, fakeGptModel],
      ),
    /duplicate modelName/,
  )
})

test("buildRegistry: rejects binding referencing unknown provider", () => {
  const orphan = defineModel({
    modelName: "orphan",
    modelType: "text",
    display: { description: "" },
    capability: {},
    failover: { enabled: true, maxAttempts: 1, delayMs: 0 },
    variantSupport: { kinds: [] },
    providers: [
      {
        provider: "not-defined",
        correspondingModelName: "x",
        weight: 50,
        enabled: true,
        pricing: {
          billingMode: "token",
          usdCostPerCall: "0",
          inputUsdPerMtok: "0",
          outputUsdPerMtok: "0",
          billingEnabled: true,
        },
      },
    ],
  })
  assert.throws(
    () => buildRegistry([fakeOpenAi], [orphan]),
    /unknown provider 'not-defined'/,
  )
})

test("buildRegistry: empty inputs produce empty index (singleton-safe)", () => {
  const reg = buildRegistry([], [])
  assert.equal(reg.providerById.size, 0)
  assert.equal(reg.modelByName.size, 0)
  assert.equal(reg.allResolvedBindings.length, 0)
})

test("makeBindingCode: result matches the code emitted in registry entries", () => {
  const reg = buildRegistry([fakeOpenAi], [fakeImageModel])
  const expected = makeBindingCode("fake-image-v1", "fake-openai")
  assert.ok(reg.bindingByCode.has(expected))

  // Bonus: defineProvider returns a literal whose properties we can read back
  // through the registry indexes — confirms identity is preserved (not copied).
  const fromReg = reg.providerById.get("fake-openai")
  assert.equal(fromReg, fakeOpenAi)
  // and defineProvider itself is reachable to keep TS happy with the import
  void defineProvider
})
