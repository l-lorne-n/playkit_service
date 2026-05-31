/**
 * Single-input handle detection for the authenticator sign-in / sign-up forms.
 *
 * We support two handle kinds: email and (mainland China) phone. Detection only
 * normalizes — Clerk remains the source of truth for what an account actually
 * supports.
 *
 * Rules:
 *   - Contains '@' → email (trimmed + lowercased)
 *   - Starts with '+' → explicit phone intent; must be a +86 mainland mobile,
 *     else `invalidPhone`. Returns E.164.
 *   - All digits (with common separators) → try +86 phone; if not a valid CN
 *     mobile, `invalidPhone`.
 *   - Otherwise → `invalid`.
 */
export type DetectedIdentifier =
  | { kind: "email"; value: string }
  | { kind: "phone"; value: string } // E.164 +86…
  | { kind: "invalidPhone" }
  | { kind: "invalid" }

export function detectIdentifier(raw: string): DetectedIdentifier {
  const trimmed = raw.trim()
  if (!trimmed) return { kind: "invalid" }

  if (trimmed.includes("@")) {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return { kind: "email", value: trimmed.toLowerCase() }
    }
    return { kind: "invalid" }
  }

  // Explicit phone intent: starts with '+'.
  if (trimmed.startsWith("+")) {
    const digits = trimmed.replace(/\D+/g, "")
    if (/^861[3-9]\d{9}$/.test(digits)) return { kind: "phone", value: `+${digits}` }
    return { kind: "invalidPhone" }
  }

  // Digits + common separators (space/dash/paren) → mainland mobile.
  if (/^[\s\-()0-9]+$/.test(trimmed)) {
    const digits = trimmed.replace(/\D+/g, "")
    if (/^1[3-9]\d{9}$/.test(digits)) return { kind: "phone", value: `+86${digits}` }
    if (/^861[3-9]\d{9}$/.test(digits)) return { kind: "phone", value: `+${digits}` }
    return { kind: "invalidPhone" }
  }

  return { kind: "invalid" }
}
