"use server"

import { revalidatePath, updateTag } from "next/cache"
import {
  createProviderKey,
  deleteProviderKey,
  migrateTemplatesToNewKey,
  testProviderKey,
  updateProviderKey,
} from "@playkit/db"
import {
  CreateKeySchema,
  DeleteKeySchema,
  MigrateAndDeleteKeySchema,
  TestKeySchema,
  UpdateKeySchema,
  type CreateKeyInput,
  type DeleteKeyInput,
  type MigrateAndDeleteKeyInput,
  type TestKeyInput,
  type UpdateKeyInput,
} from "./_schemas"
import type { TemplateUsingKey, TestKeyResult } from "./_types"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { isActor, requireActorPlatformRole } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

const MANAGERS = ["administrator", "super_admin", "creator"] as const

function invalidateKeys() {
  updateTag("keys")
  revalidatePath("/keys")
}

export async function createKeyAction(
  input: CreateKeyInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateKeySchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const created = await createProviderKey({
      provider: data.provider,
      keyName: data.keyName,
      description: data.description,
      apiKey: data.apiKey,
      expiresAt: data.expiresAt.trim().length > 0 ? data.expiresAt : null,
      adminUserId: actor.userId,
    })

    await writeAudit(actor, {
      action: "key_create",
      targetType: "provider_key",
      targetId: created.id,
      details: {
        provider: data.provider,
        keyName: data.keyName,
      },
    })

    invalidateKeys()
    return ok({ id: created.id })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.includes("已存在"))
      return fail("CONFLICT", "同 Provider 下密钥名称已存在")
    console.error("[ACTION] createKeyAction 失败", err)
    return fail("INTERNAL", "创建密钥失败")
  }
}

export async function updateKeyAction(
  input: UpdateKeyInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateKeySchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const apiKeyChanged = data.apiKey.trim().length > 0
    const updated = await updateProviderKey(data.keyId, {
      keyName: data.keyName,
      description: data.description,
      apiKey: apiKeyChanged ? data.apiKey : undefined,
      isActive: data.isActive,
      expiresAt: data.expiresAt.trim().length > 0 ? data.expiresAt : null,
      adminUserId: actor.userId,
    })

    await writeAudit(actor, {
      action: "key_update",
      targetType: "provider_key",
      targetId: data.keyId,
      details: {
        keyName: data.keyName,
        isActive: data.isActive,
        apiKeyChanged,
      },
    })

    invalidateKeys()
    return ok({ id: updated.id })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.includes("已存在"))
      return fail("CONFLICT", "同 Provider 下密钥名称已存在")
    if (msg.includes("not found")) return fail("NOT_FOUND", "密钥不存在")
    console.error("[ACTION] updateKeyAction 失败", err)
    return fail("INTERNAL", "更新密钥失败")
  }
}

export async function deleteKeyAction(
  input: DeleteKeyInput,
): Promise<
  ActionResult<
    | { deleted: true }
    | {
        deleted: false
        templates: TemplateUsingKey[]
      }
  >
> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(DeleteKeySchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const result = await deleteProviderKey(data.keyId, actor.userId)
    if (result.success) {
      await writeAudit(actor, {
        action: "key_delete",
        targetType: "provider_key",
        targetId: data.keyId,
      })
      invalidateKeys()
      return ok({ deleted: true })
    }

    if (result.errorCode === "KEY_NOT_FOUND")
      return fail("NOT_FOUND", "密钥不存在")

    if (result.errorCode === "KEY_IN_USE") {
      const templates: TemplateUsingKey[] = (result.templatesUsingKey ?? []).map(
        (t) => ({
          id: t.id,
          modelName: t.model_name,
          correspondingModelName: t.corresponding_model_name,
          provider: t.provider,
          isActive: Boolean(t.is_active),
        }),
      )
      return ok({ deleted: false, templates })
    }

    return fail("INTERNAL", "密钥删除失败")
  } catch (err) {
    console.error("[ACTION] deleteKeyAction 失败", err)
    return fail("INTERNAL", "密钥删除失败")
  }
}

export async function migrateAndDeleteKeyAction(
  input: MigrateAndDeleteKeyInput,
): Promise<ActionResult<{ migratedCount: number }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(MigrateAndDeleteKeySchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const migrate = await migrateTemplatesToNewKey(
      data.keyId,
      data.targetKeyId,
      actor.userId,
    )
    if (!migrate.success) {
      return fail("VALIDATION", migrate.error || "迁移失败")
    }

    const del = await deleteProviderKey(data.keyId, actor.userId)
    if (!del.success) {
      if (del.errorCode === "KEY_NOT_FOUND")
        return fail("NOT_FOUND", "密钥不存在")
      if (del.errorCode === "KEY_IN_USE")
        return fail(
          "CONFLICT",
          "仍有模板在使用该密钥，无法删除，请重试或刷新页面",
        )
      return fail("INTERNAL", "迁移成功但删除失败")
    }

    await writeAudit(actor, {
      action: "key_migrate_and_delete",
      targetType: "provider_key",
      targetId: data.keyId,
      details: {
        targetKeyId: data.targetKeyId,
        migratedCount: migrate.migratedCount,
      },
    })

    invalidateKeys()
    return ok({ migratedCount: migrate.migratedCount })
  } catch (err) {
    console.error("[ACTION] migrateAndDeleteKeyAction 失败", err)
    return fail("INTERNAL", "迁移并删除失败")
  }
}

export async function testKeyAction(
  input: TestKeyInput,
): Promise<ActionResult<TestKeyResult>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(TestKeySchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const result = await testProviderKey(data.keyId)

    await writeAudit(actor, {
      action: "key_test",
      targetType: "provider_key",
      targetId: data.keyId,
      details: {
        success: result.success,
        responseTimeMs: result.responseTime,
        testedModel: result.testedModel ?? null,
        error: result.error ?? null,
      },
    })

    invalidateKeys()
    return ok({
      success: result.success,
      error: result.error ?? null,
      responseTime: result.responseTime,
      testedModel: result.testedModel ?? null,
    })
  } catch (err) {
    console.error("[ACTION] testKeyAction 失败", err)
    return fail("INTERNAL", "测试密钥失败")
  }
}
