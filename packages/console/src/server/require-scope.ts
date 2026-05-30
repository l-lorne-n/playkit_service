import {
  hasScope,
  requireScope as requireScopePure,
  type AuthContext,
  type ResourceContext,
  type Scope,
} from "@playkit/auth/scopes"
import { fail, type ActionFail } from "./action-result"

/**
 * Server-action adapter for `@playkit/auth/scopes#requireScope`.
 *
 * Returns `null` when the caller has the scope (caller proceeds), or an
 * `ActionFail` to return straight from the server action handler:
 *
 * ```ts
 * const denial = requireScopeAction(ctx, "game:delete", { gameId })
 * if (denial) return denial
 * ```
 */
export function requireScopeAction(
  ctx: AuthContext,
  scope: Scope,
  resource?: ResourceContext,
): ActionFail | null {
  const denial = requireScopePure(ctx, scope, resource)
  if (!denial) return null
  return fail(denial.code, denial.message)
}

// Re-export the underlying pure check for callers that don't need the
// ActionResult adapter (e.g. for hiding UI buttons optimistically server-side).
export { hasScope, type AuthContext, type ResourceContext, type Scope }
