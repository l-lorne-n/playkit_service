import "server-only"

import type { Scope } from "@playkit/auth/scopes"
import type { ActionFail } from "@playkit/console/server"
import {
  requireAccess,
  toAccessAction,
  type AccessDenial,
  type AccessResult,
} from "@/utils/access"

/**
 * Wallet-scope confirmer.
 *
 * Thin, wallet-typed alias over the central {@link requireAccess} confirmer in
 * `@/utils/access`. Kept as its own entrypoint because the wallet domain only
 * ever needs the two workspace scopes below and a number of call sites import
 * these names; the actual logic lives in the shared confirmer.
 */

type WalletScope = Extract<Scope, "wallet:read" | "wallet:manage">

export type WalletScopeFailure = AccessDenial
export type WalletScopeResult = AccessResult

export async function requireWalletScope(
  scope: WalletScope,
): Promise<WalletScopeResult> {
  return requireAccess(scope)
}

export function walletScopeFailureToAction(
  result: WalletScopeFailure,
): ActionFail {
  return toAccessAction(result)
}
