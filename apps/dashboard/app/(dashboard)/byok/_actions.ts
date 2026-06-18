"use server"

import { revalidatePath } from "next/cache"
import { setStudioProviderKey, disableStudioProviderKey } from "@playkit/db"
import { listAllResolvedBindings } from "@playkit/db/model-catalog"
import { fail, ok, validate, type ActionResult } from "@playkit/console/server"
import { getOwnerContext } from "@/utils/owner"
import {
  SetByokKeySchema,
  DisableByokKeySchema,
  type SetByokKeyInput,
  type DisableByokKeyInput,
} from "./_schemas"
import { testProviderKeyViaApi, type KeyTestVerdict } from "@playkit/common/provider-key-test"

/** Provider ids that actually carry an official binding — the only BYOK targets. */
function officialProviderIds(): Set<string> {
  const ids = new Set<string>()
  for (const rb of listAllResolvedBindings()) {
    if (rb.binding.isOfficial) ids.add(rb.provider.id)
  }
  return ids
}

/** Resolve owner + enforce manage permission (personal owner, or org admin). */
async function requireManage() {
  const ctx = await getOwnerContext()
  const canManage = !ctx.isOrganization || ctx.orgRole === "org:admin"
  if (!canManage) return null
  return ctx
}

function revalidate() {
  revalidatePath("/byok")
}

export async function setByokKeyAction(
  input: SetByokKeyInput,
): Promise<ActionResult<{ provider: string }>> {
  const ctx = await requireManage()
  if (!ctx) return fail("FORBIDDEN", "Only the workspace owner or an organization admin can manage keys.")

  const parsed = validate(SetByokKeySchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  if (!officialProviderIds().has(data.provider)) {
    return fail("VALIDATION", "Unsupported provider.")
  }

  try {
    await setStudioProviderKey({
      ownerId: ctx.ownerId,
      provider: data.provider,
      plaintextKey: data.apiKey.trim(),
      createdBy: ctx.userId,
      expiresAt: data.expiresAt ?? null,
      exclusive: data.exclusive ?? false,
    })
    revalidate()
    return ok({ provider: data.provider })
  } catch (err) {
    console.error("[BYOK] setByokKeyAction failed", err)
    return fail("INTERNAL", "Failed to save the key.")
  }
}

export async function testByokKeyAction(
  input: { provider: string; apiKey: string },
): Promise<ActionResult<{ verdict: KeyTestVerdict }>> {
  const ctx = await requireManage()
  if (!ctx) return fail("FORBIDDEN", "Only the workspace owner or an organization admin can manage keys.")
  if (!officialProviderIds().has(input.provider)) return fail("VALIDATION", "Unsupported provider.")
  if (!input.apiKey?.trim()) return fail("VALIDATION", "API key is required.")
  const verdict = await testProviderKeyViaApi(input.provider, input.apiKey)
  return ok({ verdict })
}

export async function disableByokKeyAction(
  input: DisableByokKeyInput,
): Promise<ActionResult<{ provider: string }>> {
  const ctx = await requireManage()
  if (!ctx) return fail("FORBIDDEN", "Only the workspace owner or an organization admin can manage keys.")

  const parsed = validate(DisableByokKeySchema, input)
  if (!parsed.ok) return parsed

  try {
    await disableStudioProviderKey(ctx.ownerId, parsed.data.provider)
    revalidate()
    return ok({ provider: parsed.data.provider })
  } catch (err) {
    console.error("[BYOK] disableByokKeyAction failed", err)
    return fail("INTERNAL", "Failed to remove the key.")
  }
}
