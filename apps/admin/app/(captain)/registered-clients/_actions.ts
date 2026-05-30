"use server"

import { randomBytes } from "crypto"
import { revalidatePath, updateTag } from "next/cache"
import {
  createRegisteredClient,
  deleteRegisteredClient,
  getRegisteredClientById,
  rotateRegisteredClientSecret,
  updateRegisteredClient,
} from "@playkit/db"
import { hashClientSecret } from "@/lib/registered-clients"
import {
  CreateClientSchema,
  IdOnlySchema,
  ToggleActiveSchema,
  UpdateClientSchema,
  type CreateClientInput,
  type IdOnlyInput,
  type ToggleActiveInput,
  type UpdateClientInput,
} from "./_schemas"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { isActor, requireActorPlatformRole } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

const ADMINS = ["administrator", "super_admin", "creator"] as const

function invalidate() {
  updateTag("registered-clients")
  revalidatePath("/registered-clients")
}

function parseCommaSeparated(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
    ),
  )
}

function normalizeScopes(input: string[]): string[] {
  return Array.from(
    new Set(
      input
        .map((s) => (typeof s === "string" ? s.trim() : ""))
        .filter((s) => s.length > 0),
    ),
  )
}

function parseGameIds(raw: string | undefined): string[] | null {
  if (raw === undefined || raw.trim().length === 0) return null
  const ids = parseCommaSeparated(raw)
  return ids.length > 0 ? ids : null
}

export async function createRegisteredClientAction(
  input: CreateClientInput,
): Promise<ActionResult<{ id: string; clientId: string; clientSecret: string }>> {
  const actor = await requireActorPlatformRole([...ADMINS])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateClientSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const scopes = normalizeScopes(data.allowedScopes)
  if (scopes.length === 0)
    return fail("VALIDATION", "请至少填写一个 scope")

  const clientSecret = randomBytes(32).toString("hex")
  const secretHash = await hashClientSecret(clientSecret)

  try {
    const created = await createRegisteredClient({
      clientId: data.clientId,
      clientName: data.clientName,
      clientSecretHash: secretHash,
      autoConsent: data.autoConsent,
      allowedScopes: scopes,
      allowedGameIds: parseGameIds(data.allowedGameIds),
      notes: data.notes.trim().length > 0 ? data.notes : null,
    })

    await writeAudit(actor, {
      action: "registered_client_create",
      targetType: "registered_client",
      targetId: created.id,
      details: {
        clientId: data.clientId,
        autoConsent: data.autoConsent,
        scopes,
      },
    })

    invalidate()
    return ok({
      id: created.id,
      clientId: created.client_id,
      clientSecret,
    })
  } catch (err) {
    const anyErr = err as { code?: string; message?: string }
    if (anyErr.code === "23505")
      return fail("CONFLICT", "Client ID 已存在")
    console.error("[ACTION] createRegisteredClientAction 失败", err)
    return fail("INTERNAL", "创建失败")
  }
}

export async function updateRegisteredClientAction(
  input: UpdateClientInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...ADMINS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateClientSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const existing = await getRegisteredClientById(data.id)
    if (!existing) return fail("NOT_FOUND", "客户端不存在")

    const normalizedScopes =
      data.allowedScopes !== undefined
        ? normalizeScopes(data.allowedScopes)
        : undefined

    await updateRegisteredClient(data.id, {
      clientName: data.clientName,
      autoConsent: data.autoConsent,
      allowedScopes: normalizedScopes,
      allowedGameIds:
        data.allowedGameIds !== undefined
          ? parseGameIds(data.allowedGameIds)
          : undefined,
      notes:
        data.notes !== undefined
          ? data.notes.trim().length > 0
            ? data.notes
            : null
          : undefined,
      isActive: data.isActive,
    })

    await writeAudit(actor, {
      action: "registered_client_update",
      targetType: "registered_client",
      targetId: data.id,
      details: {
        clientName: data.clientName,
        autoConsent: data.autoConsent,
        scopes: normalizedScopes,
        gameIds: data.allowedGameIds !== undefined ? parseGameIds(data.allowedGameIds) : undefined,
        isActive: data.isActive,
      },
    })

    invalidate()
    return ok({ id: data.id })
  } catch (err) {
    console.error("[ACTION] updateRegisteredClientAction 失败", err)
    return fail("INTERNAL", "更新失败")
  }
}

export async function toggleRegisteredClientActiveAction(
  input: ToggleActiveInput,
): Promise<ActionResult<{ id: string; isActive: boolean }>> {
  const actor = await requireActorPlatformRole([...ADMINS])
  if (!isActor(actor)) return actor

  const parsed = validate(ToggleActiveSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const existing = await getRegisteredClientById(data.id)
    if (!existing) return fail("NOT_FOUND", "客户端不存在")

    await updateRegisteredClient(data.id, { isActive: data.isActive })

    await writeAudit(actor, {
      action: data.isActive
        ? "registered_client_activate"
        : "registered_client_deactivate",
      targetType: "registered_client",
      targetId: data.id,
      details: { clientId: existing.client_id },
    })

    invalidate()
    return ok({ id: data.id, isActive: data.isActive })
  } catch (err) {
    console.error("[ACTION] toggleRegisteredClientActiveAction 失败", err)
    return fail("INTERNAL", "状态更新失败")
  }
}

export async function regenerateRegisteredClientSecretAction(
  input: IdOnlyInput,
): Promise<ActionResult<{ id: string; clientSecret: string }>> {
  const actor = await requireActorPlatformRole([...ADMINS])
  if (!isActor(actor)) return actor

  const parsed = validate(IdOnlySchema, input)
  if (!parsed.ok) return parsed
  const { id } = parsed.data

  try {
    const existing = await getRegisteredClientById(id)
    if (!existing) return fail("NOT_FOUND", "客户端不存在")

    const secret = randomBytes(32).toString("hex")
    const hash = await hashClientSecret(secret)
    await rotateRegisteredClientSecret(id, hash)

    await writeAudit(actor, {
      action: "registered_client_rotate_secret",
      targetType: "registered_client",
      targetId: id,
      details: { clientId: existing.client_id },
    })

    invalidate()
    return ok({ id, clientSecret: secret })
  } catch (err) {
    console.error("[ACTION] regenerateRegisteredClientSecretAction 失败", err)
    return fail("INTERNAL", "重新生成密钥失败")
  }
}

export async function deleteRegisteredClientAction(
  input: IdOnlyInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...ADMINS])
  if (!isActor(actor)) return actor

  const parsed = validate(IdOnlySchema, input)
  if (!parsed.ok) return parsed
  const { id } = parsed.data

  try {
    const existing = await getRegisteredClientById(id)
    if (!existing) return fail("NOT_FOUND", "客户端不存在")

    await deleteRegisteredClient(id)

    await writeAudit(actor, {
      action: "registered_client_delete",
      targetType: "registered_client",
      targetId: id,
      details: { clientId: existing.client_id },
    })

    invalidate()
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] deleteRegisteredClientAction 失败", err)
    return fail("INTERNAL", "删除失败")
  }
}
