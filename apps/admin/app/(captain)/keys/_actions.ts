"use server"

import { revalidatePath, updateTag } from "next/cache"
import {
  appendKeyName,
  createProviderMetadata,
  deleteProviderMetadata,
  decryptApiKey,
  encryptApiKey,
  removeKeyNameAt,
  setKeyNameAt,
  setProviderLabel,
  type EncryptedProviderKeys,
} from "@playkit/db"
import {
  AddKeySchema,
  CreateProviderSchema,
  RemoveKeySchema,
  RemoveProviderSchema,
  SetKeyNameSchema,
  SetLabelSchema,
  TestKeySchema,
  type AddKeyInput,
  type CreateProviderInput,
  type RemoveKeyInput,
  type RemoveProviderInput,
  type SetKeyNameInput,
  type SetLabelInput,
  type TestKeyInput,
} from "./_schemas"
import { readProviderKeysItem, writeProviderKeysItem } from "./_edge-config"
import { resolveKeyTestTarget, probeChatKey, type KeyTestVerdict } from "./_key-test"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { isActor, requireActorPlatformRole } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

const MANAGERS = ["administrator", "super_admin", "creator"] as const

function invalidateKeys() {
  updateTag("keys")
  revalidatePath("/keys")
}

async function mutate(
  fn: (current: EncryptedProviderKeys) => EncryptedProviderKeys,
): Promise<EncryptedProviderKeys> {
  const current = await readProviderKeysItem()
  const next = fn(current)
  await writeProviderKeysItem(next)
  return next
}

export async function createProviderAction(
  input: CreateProviderInput,
): Promise<ActionResult<{ provider: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateProviderSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data
  const label = data.label.trim() || null
  const keyName = data.keyName.trim()

  try {
    const ciphertext = await encryptApiKey(data.apiKey)
    await mutate((current) => {
      if (current[data.provider]) {
        throw new Error("PROVIDER_EXISTS")
      }
      return {
        ...current,
        [data.provider]: { keys: [ciphertext] },
      }
    })
    // EC succeeded — now mirror DB metadata. If this throws the next admin
    // load shows the provider with no label / "Unnamed" first key, which is
    // recoverable from the UI.
    await createProviderMetadata({
      providerId: data.provider,
      label,
      initialKeyName: keyName,
    })

    await writeAudit(actor, {
      action: "provider_keys_create",
      targetType: "edge_config_provider",
      targetId: data.provider,
      details: { label, keyName },
    })

    invalidateKeys()
    return ok({ provider: data.provider })
  } catch (err) {
    if (err instanceof Error && err.message === "PROVIDER_EXISTS") {
      return fail("CONFLICT", "该 provider 已存在")
    }
    console.error("[ACTION] createProviderAction 失败", err)
    return fail("INTERNAL", "创建 provider 失败")
  }
}

export async function addKeyAction(
  input: AddKeyInput,
): Promise<ActionResult<{ keyIndex: number }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(AddKeySchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data
  const keyName = data.keyName.trim()

  try {
    const ciphertext = await encryptApiKey(data.apiKey)
    let newIndex = -1
    await mutate((current) => {
      const entry = current[data.provider]
      if (!entry) throw new Error("PROVIDER_NOT_FOUND")
      const nextKeys = [...entry.keys, ciphertext]
      newIndex = nextKeys.length - 1
      return { ...current, [data.provider]: { keys: nextKeys } }
    })
    await appendKeyName(data.provider, keyName)

    await writeAudit(actor, {
      action: "provider_keys_add_key",
      targetType: "edge_config_provider",
      targetId: data.provider,
      details: { keyIndex: newIndex, keyName },
    })

    invalidateKeys()
    return ok({ keyIndex: newIndex })
  } catch (err) {
    if (err instanceof Error && err.message === "PROVIDER_NOT_FOUND") {
      return fail("NOT_FOUND", "provider 不存在")
    }
    console.error("[ACTION] addKeyAction 失败", err)
    return fail("INTERNAL", "添加密钥失败")
  }
}

export async function removeKeyAction(
  input: RemoveKeyInput,
): Promise<ActionResult<{ remaining: number }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(RemoveKeySchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    let remaining = 0
    await mutate((current) => {
      const entry = current[data.provider]
      if (!entry) throw new Error("PROVIDER_NOT_FOUND")
      if (data.keyIndex >= entry.keys.length) {
        throw new Error("INDEX_OUT_OF_RANGE")
      }
      const nextKeys = entry.keys.filter((_, i) => i !== data.keyIndex)
      remaining = nextKeys.length
      return { ...current, [data.provider]: { keys: nextKeys } }
    })
    await removeKeyNameAt(data.provider, data.keyIndex)

    await writeAudit(actor, {
      action: "provider_keys_remove_key",
      targetType: "edge_config_provider",
      targetId: data.provider,
      details: { keyIndex: data.keyIndex, remaining },
    })

    invalidateKeys()
    return ok({ remaining })
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "PROVIDER_NOT_FOUND")
        return fail("NOT_FOUND", "provider 不存在")
      if (err.message === "INDEX_OUT_OF_RANGE")
        return fail("VALIDATION", "key index 越界")
    }
    console.error("[ACTION] removeKeyAction 失败", err)
    return fail("INTERNAL", "删除密钥失败")
  }
}

export async function setKeyNameAction(
  input: SetKeyNameInput,
): Promise<ActionResult<{ name: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(SetKeyNameSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data
  const name = data.name.trim()

  try {
    await setKeyNameAt(data.provider, data.keyIndex, name)

    await writeAudit(actor, {
      action: "provider_keys_set_key_name",
      targetType: "edge_config_provider",
      targetId: data.provider,
      details: { keyIndex: data.keyIndex, name },
    })

    invalidateKeys()
    return ok({ name })
  } catch (err) {
    console.error("[ACTION] setKeyNameAction 失败", err)
    return fail("INTERNAL", "重命名 key 失败")
  }
}

export async function setProviderLabelAction(
  input: SetLabelInput,
): Promise<ActionResult<{ label: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(SetLabelSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data
  const label = data.label.trim()

  try {
    await setProviderLabel(data.provider, label || null)

    await writeAudit(actor, {
      action: "provider_keys_set_label",
      targetType: "edge_config_provider",
      targetId: data.provider,
      details: { label },
    })

    invalidateKeys()
    return ok({ label })
  } catch (err) {
    console.error("[ACTION] setProviderLabelAction 失败", err)
    return fail("INTERNAL", "更新 label 失败")
  }
}

export async function removeProviderAction(
  input: RemoveProviderInput,
): Promise<ActionResult<{ removed: true }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(RemoveProviderSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await mutate((current) => {
      if (!current[data.provider]) throw new Error("PROVIDER_NOT_FOUND")
      const next = { ...current }
      delete next[data.provider]
      return next
    })
    await deleteProviderMetadata(data.provider)

    await writeAudit(actor, {
      action: "provider_keys_remove_provider",
      targetType: "edge_config_provider",
      targetId: data.provider,
    })

    invalidateKeys()
    return ok({ removed: true })
  } catch (err) {
    if (err instanceof Error && err.message === "PROVIDER_NOT_FOUND") {
      return fail("NOT_FOUND", "provider 不存在")
    }
    console.error("[ACTION] removeProviderAction 失败", err)
    return fail("INTERNAL", "删除 provider 失败")
  }
}

// ---------------------------------------------------------------------------
// Test a stored key: decrypt it and run ONE live minimal model call against a
// model the provider serves, reporting whether the key authenticated.
//
// Note: this issues a real (tiny, ~sub-cent) request using the key. It is a
// manual maintainer action, not on any hot path. The probe URL/model come from
// the code catalog (trusted), never from request input — no SSRF surface.
// ---------------------------------------------------------------------------
export async function testKeyAction(
  input: TestKeyInput,
): Promise<
  ActionResult<{
    provider: string
    keyIndex: number
    verdict: KeyTestVerdict
    httpStatus: number
    model: string
  }>
> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(TestKeySchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  // Resolve where to send the probe (from the catalog).
  const target = resolveKeyTestTarget(data.provider)
  if (!target.ok) {
    return fail("VALIDATION", target.reason)
  }

  // Decrypt the specific stored key at this index.
  let apiKey: string
  try {
    const current = await readProviderKeysItem()
    const entry = current[data.provider]
    if (!entry) return fail("NOT_FOUND", "provider 不存在")
    const ciphertext = entry.keys[data.keyIndex]
    if (!ciphertext) return fail("NOT_FOUND", "该 key 不存在")
    apiKey = await decryptApiKey(ciphertext)
  } catch (err) {
    console.error("[ACTION] testKeyAction decrypt 失败", err)
    return fail("INTERNAL", "读取密钥失败")
  }

  // Run the live probe.
  let result: Awaited<ReturnType<typeof probeChatKey>>
  try {
    result = await probeChatKey(target.chatUrl, target.model, apiKey)
  } catch (err) {
    console.error("[ACTION] testKeyAction probe 网络错误", err)
    const reason =
      err instanceof Error && err.name === "TimeoutError"
        ? "测试请求超时（20s）"
        : "测试请求网络错误"
    return fail("INTERNAL", reason)
  }

  await writeAudit(actor, {
    action: "provider_keys_test_key",
    targetType: "edge_config_provider",
    targetId: data.provider,
    details: {
      keyIndex: data.keyIndex,
      model: target.model,
      httpStatus: result.status,
      verdict: result.verdict,
    },
  })

  return ok({
    provider: data.provider,
    keyIndex: data.keyIndex,
    verdict: result.verdict,
    httpStatus: result.status,
    model: target.model,
  })
}
