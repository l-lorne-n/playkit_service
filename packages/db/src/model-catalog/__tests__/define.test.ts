import { test } from "node:test"
import assert from "node:assert/strict"
import { defineModel, defineProvider } from "../define"

test("defineProvider: accepts a well-formed definition", () => {
  const p = defineProvider({
    id: "openai",
    displayName: "OpenAI",
    sdkType: "openai",
    baseUrl: "https://api.openai.com/v1",
    keyRef: "openai:primary",
  })
  assert.equal(p.id, "openai")
  // Returned literal is frozen
  assert.throws(() => {
    ;(p as { id: string }).id = "mutated"
  })
})

test("defineProvider: pool keyRef ('provider:*') is accepted", () => {
  const p = defineProvider({
    id: "openai",
    displayName: "OpenAI",
    sdkType: "openai",
    baseUrl: "https://api.openai.com/v1",
    keyRef: "openai:*",
  })
  assert.equal(p.keyRef, "openai:*")
})

test("defineProvider: rejects invalid id", () => {
  assert.throws(
    () =>
      defineProvider({
        id: "OpenAI",
        displayName: "OpenAI",
        sdkType: "openai",
        baseUrl: "https://api.openai.com/v1",
        keyRef: "openai:primary",
      }),
    /invalid id/,
  )
})

test("defineProvider: rejects non-http baseUrl", () => {
  assert.throws(
    () =>
      defineProvider({
        id: "openai",
        displayName: "OpenAI",
        sdkType: "openai",
        baseUrl: "ftp://no",
        keyRef: "openai:primary",
      }),
    /baseUrl/,
  )
})

test("defineProvider: rejects malformed keyRef", () => {
  assert.throws(
    () =>
      defineProvider({
        id: "openai",
        displayName: "OpenAI",
        sdkType: "openai",
        baseUrl: "https://api.openai.com/v1",
        keyRef: "no-colon",
      }),
    /keyRef/,
  )
})

test("defineModel: requires at least one binding", () => {
  assert.throws(
    () =>
      defineModel({
        modelName: "x",
        modelType: "text",
        display: { description: "" },
        capability: {},
        failover: { enabled: true, maxAttempts: 1, delayMs: 0 },
        variantSupport: { kinds: [] },
        providers: [],
      }),
    /at least one provider/,
  )
})

test("defineModel: rejects duplicate provider bindings", () => {
  assert.throws(
    () =>
      defineModel({
        modelName: "x",
        modelType: "text",
        display: { description: "" },
        capability: {},
        failover: { enabled: true, maxAttempts: 1, delayMs: 0 },
        variantSupport: { kinds: [] },
        providers: [
          {
            provider: "p",
            correspondingModelName: "y",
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
          {
            provider: "p",
            correspondingModelName: "y2",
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
      }),
    /duplicate binding/,
  )
})

test("defineModel: rejects out-of-range weight", () => {
  assert.throws(
    () =>
      defineModel({
        modelName: "x",
        modelType: "text",
        display: { description: "" },
        capability: {},
        failover: { enabled: true, maxAttempts: 1, delayMs: 0 },
        variantSupport: { kinds: [] },
        providers: [
          {
            provider: "p",
            correspondingModelName: "y",
            weight: 200,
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
      }),
    /weight/,
  )
})

test("defineModel: freezes the returned model and providers array", () => {
  const m = defineModel({
    modelName: "x",
    modelType: "text",
    display: { description: "" },
    capability: {},
    failover: { enabled: true, maxAttempts: 1, delayMs: 0 },
    variantSupport: { kinds: ["voice_clone"] },
    providers: [
      {
        provider: "p",
        correspondingModelName: "y",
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
  assert.ok(Object.isFrozen(m))
  assert.ok(Object.isFrozen(m.providers))
  assert.ok(Object.isFrozen(m.providers[0]))
  assert.ok(Object.isFrozen(m.providers[0].pricing))
  assert.ok(Object.isFrozen(m.variantSupport))
  assert.equal(m.variantSupport.kinds[0], "voice_clone")
})
