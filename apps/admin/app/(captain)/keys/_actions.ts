"use server"

import { revalidatePath, updateTag } from "next/cache"
import { encryptApiKey, type EncryptedProviderKeys } from "@playkit/db"
import {
  AddKeySchema,
  CreateProviderSchema,
  RemoveKeySchema,
  RemoveProviderSchema,
  SetLabelSchema,
  type AddKeyInput,
  type CreateProviderInput,
  type RemoveKeyInput,
  type RemoveProviderInput,
  type SetLabelInput,
} from "./_schemas"
import { readProviderKeysItem, writeProviderKeysItem } from "./_edge-config"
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

  try {
    const ciphertext = await encryptApiKey(data.apiKey)
    const next = await mutate((current) => {
      if (current[data.provider]) {
        throw new Error("PROVIDER_EXISTS")
      }
      return {
        ...current,
        [data.provider]: {
          label: data.label.trim() || undefined,
          keys: [ciphertext],
        },
      }
    })

    await writeAudit(actor, {
      action: "provider_keys_create",
      targetType: "edge_config_provider",
      targetId: data.provider,
      details: { keyCount: next[data.provider]?.keys.length ?? 0 },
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

  try {
    const ciphertext = await encryptApiKey(data.apiKey)
    let newIndex = -1
    await mutate((current) => {
      const entry = current[data.provider]
      if (!entry) throw new Error("PROVIDER_NOT_FOUND")
      const nextKeys = [...entry.keys, ciphertext]
      newIndex = nextKeys.length - 1
      return {
        ...current,
        [data.provider]: { ...entry, keys: nextKeys },
      }
    })

    await writeAudit(actor, {
      action: "provider_keys_add_key",
      targetType: "edge_config_provider",
      targetId: data.provider,
      details: { keyIndex: newIndex },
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
      return {
        ...current,
        [data.provider]: { ...entry, keys: nextKeys },
      }
    })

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

export async function setProviderLabelAction(
  input: SetLabelInput,
): Promise<ActionResult<{ label: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(SetLabelSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const label = data.label.trim()
    await mutate((current) => {
      const entry = current[data.provider]
      if (!entry) throw new Error("PROVIDER_NOT_FOUND")
      return {
        ...current,
        [data.provider]: { ...entry, label: label || undefined },
      }
    })

    await writeAudit(actor, {
      action: "provider_keys_set_label",
      targetType: "edge_config_provider",
      targetId: data.provider,
      details: { label },
    })

    invalidateKeys()
    return ok({ label })
  } catch (err) {
    if (err instanceof Error && err.message === "PROVIDER_NOT_FOUND") {
      return fail("NOT_FOUND", "provider 不存在")
    }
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
