import { createAdminAction } from "@playkit/db"
import type { Actor } from "./require"
import type { ActionResult } from "./action-result"

type AuditInput = {
  action: string
  targetType: string
  targetId: string
  details?: unknown
}

export async function writeAudit(actor: Actor, input: AuditInput): Promise<void> {
  try {
    await createAdminAction(
      actor.userId,
      input.action,
      input.targetType,
      input.targetId,
      { actorRole: actor.role, ...(input.details as object | undefined) },
    )
  } catch (err) {
    console.error("[AUDIT] failed to record action", input.action, err)
  }
}

export function withAudit<Args extends unknown[], T>(
  resolveAudit: (actor: Actor, ...args: Args) => AuditInput | null,
  fn: (actor: Actor, ...args: Args) => Promise<ActionResult<T>>,
): (actor: Actor, ...args: Args) => Promise<ActionResult<T>> {
  return async (actor, ...args) => {
    const result = await fn(actor, ...args)
    if (result.ok) {
      const audit = resolveAudit(actor, ...args)
      if (audit) await writeAudit(actor, audit)
    }
    return result
  }
}
