/**
 * Maps a thrown Clerk error (v6 classic API throws ClerkAPIResponseError) to a
 * stable i18n key under the account `translations` table. Falls back to a
 * generic key per flow.
 */
export interface ClerkApiError {
  code?: string
  message?: string
  longMessage?: string
}

/** Extract the first error item from a thrown Clerk error, if shaped like one. */
export function firstClerkError(err: unknown): ClerkApiError | null {
  if (!err || typeof err !== "object") return null
  const e = err as { errors?: ClerkApiError[]; code?: string; message?: string }
  if (Array.isArray(e.errors) && e.errors[0]) return e.errors[0]
  if (e.code || e.message) return e as ClerkApiError
  return null
}

const SIGN_IN_MAP: Record<string, string> = {
  form_password_incorrect: "error_login_incomplete",
  form_identifier_not_found: "error_login_failed",
  form_param_format_invalid: "auth_error_identifier_format",
  too_many_attempts: "auth_error_too_many",
  client_state_invalid: "auth_error_too_many",
  form_code_incorrect: "error_code_incorrect",
  verification_expired: "error_code_incorrect",
  verification_failed: "error_verification_failed",
}

const SIGN_UP_MAP: Record<string, string> = {
  form_code_incorrect: "error_code_incorrect",
  verification_expired: "error_code_incorrect",
  verification_failed: "error_verification_failed",
  form_param_format_invalid: "auth_error_identifier_format",
  form_param_format_invalid__phone_number: "auth_error_invalid_phone",
  too_many_attempts: "auth_error_too_many",
}

export function mapSignInError(err: ClerkApiError | null): string {
  if (!err) return "error_auth_failed"
  return SIGN_IN_MAP[err.code ?? ""] ?? "error_auth_failed"
}

export function mapSignUpError(err: ClerkApiError | null): string {
  if (!err) return "error_auth_failed"
  return SIGN_UP_MAP[err.code ?? ""] ?? "error_auth_failed"
}

const EXISTS_CODES = new Set(["form_identifier_exists", "identifier_already_signed_in"])

/** True when sign-up failed because the identifier already has an account. */
export function isIdentifierExists(err: ClerkApiError | null): boolean {
  if (!err) return false
  if (err.code && EXISTS_CODES.has(err.code)) return true
  const msg = (err.message ?? "").toLowerCase()
  return msg.includes("is taken") || msg.includes("already")
}
